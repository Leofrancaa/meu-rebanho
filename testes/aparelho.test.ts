import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { RepositorioIndexedDB } from "@/lib/dados/indexeddb";
import { ErroDeConexao, type Mudancas, type Novidades, type Nuvem } from "@/lib/dados/nuvem";
import { Sincronizador } from "@/lib/dados/sincronizador";
import type { FotoPronta, NovaEntrada } from "@/lib/tipos";
import { bancoDeTeste, type BancoDeTeste } from "./banco";

let banco: BancoDeTeste;
let fazenda: { id: string; codigoConvite: string };
let armazem: Map<string, Blob>;
let leo: string;

const foto = (texto: string): FotoPronta => ({ mini: new Blob([`m-${texto}`]), grande: new Blob([`g-${texto}`]) });
const entrada = (numero: string, extra: Partial<NovaEntrada> = {}): NovaEntrada => ({
  numero,
  categoria: "Boi",
  motivo: "compra",
  data: "2026-12-01",
  pesoKg: 400,
  ...extra,
});

/** Um celular: IndexedDB próprio, ligado ao mesmo banco e às mesmas fotos dos outros. */
class Celular {
  online = true;
  /** Perde a resposta depois que o banco já gravou, como em um sinal ruim. */
  perderResposta = 0;
  durante?: () => Promise<unknown>;
  chamadas = 0;
  readonly idb = new IDBFactory();
  readonly local = new RepositorioIndexedDB();
  readonly sinc: Sincronizador;

  constructor() {
    const checar = () => {
      if (!this.online) throw new ErroDeConexao();
    };
    const nuvem: Nuvem = {
      sincronizar: async (f: string, desde: number, m: Mudancas): Promise<Novidades> => {
        checar();
        this.chamadas++;
        const r = await banco.chamar(leo, "sincronizar", { p_fazenda: f, p_desde: desde, p_mudancas: m });
        await this.durante?.();
        this.durante = undefined;
        if (this.perderResposta-- > 0) throw new ErroDeConexao();
        return r;
      },
      enviarFoto: async (id, f) => {
        checar();
        for (const [t, b] of Object.entries(f)) if (b instanceof Blob) armazem.set(`${id}/${t}`, b);
      },
      baixarFotos: async (ids, t) => {
        checar();
        return ids.map((id) => armazem.get(`${id}/${t}`) ?? null);
      },
      apagarFoto: async (id) => {
        checar();
        for (const t of ["mini", "grande"]) armazem.delete(`${id}/${t}`);
      },
    };
    this.sinc = new Sincronizador(this.local, nuvem);
  }

  /** O IndexedDB é global; cada celular abre o seu antes de tudo. */
  async abrir() {
    globalThis.indexedDB = this.idb;
    await this.local.carregar();
    return this;
  }
  async ligar(id = fazenda.id) {
    await this.local.ligarConta({ usuario: "leo", fazendaId: id, codigoConvite: "X" });
    await this.sinc.sincronizar();
    return this;
  }
  numeros = async () => (await this.local.carregar()).animais.map((a) => a.numero).sort();
}
const novo = () => new Celular().abrir();

beforeAll(async () => {
  banco = await bancoDeTeste();
}, 30_000);

beforeEach(async () => {
  leo = crypto.randomUUID();
  armazem = new Map();
  fazenda = await banco.chamar(leo, "criar_fazenda", { p_nome: "Boa Vista" });
});

test("quem já usava a versão anterior não perde nada, e tudo sobe ao entrar na conta", async () => {
  const c = new Celular();
  globalThis.indexedDB = c.idb;
  const antigo = await openDB("meu-rebanho", 1, {
    upgrade(db) {
      db.createObjectStore("animais", { keyPath: "id" });
      db.createObjectStore("pesagens", { keyPath: "id" }).createIndex("animalId", "animalId");
      db.createObjectStore("movimentos", { keyPath: "id" }).createIndex("animalId", "animalId");
      db.createObjectStore("fotos", { keyPath: "id" });
      db.createObjectStore("config");
    },
  });
  const [id, fotoId, exemplo] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await antigo.put("animais", { id, numero: "0007", categoria: "Vaca", fotoId, criadoEm: 1 });
  await antigo.put("animais", { id: exemplo, numero: "0101", categoria: "Boi", criadoEm: 1, exemplo: true });
  await antigo.put("pesagens", { id: crypto.randomUUID(), animalId: id, data: "2026-12-01", pesoKg: 410.5, criadoEm: 1 });
  await antigo.put("fotos", { id: fotoId, ...foto("vaca") });
  await antigo.put("config", "Sítio", "nomeFazenda");
  antigo.close();

  await c.abrir();
  expect(await c.numeros()).toEqual(["0007", "0101"]);
  expect((await c.local.carregar()).nomeFazenda).toBe("Sítio");
  await c.ligar();
  expect(c.sinc.estado).toMatchObject({ situacao: "parado", pendentes: 0, recusados: 0 });

  const outro = await (await novo()).ligar();
  const { animais, pesagens } = await outro.local.carregar();
  expect(animais).toEqual([{ id, numero: "0007", categoria: "Vaca", fotoId, criadoEm: 1 }]);
  expect(pesagens[0].pesoKg).toBe(410.5);
  expect(await (await outro.local.lerFoto(fotoId))?.mini?.text()).toBe("m-vaca");
});

const exemplos = async (c: Celular) => (await c.local.carregar()).animais.filter((a) => a.exemplo);

test("os exemplos continuam depois de entrar na conta e nada deles vai para a nuvem", async () => {
  const c = await novo();
  await c.local.prepararPrimeiroUso();
  await c.local.registrarEntrada(entrada("9001"));
  await c.ligar();
  await c.local.prepararPrimeiroUso();
  const [ex, outroEx] = (await exemplos(c)).filter((a) => a.categoria === "Vaca");
  expect(await exemplos(c)).toHaveLength(14);

  await c.local.registrarPesagem({ animalId: ex.id, data: "2027-01-10", pesoKg: 500 });
  await c.local.excluirPesagem((await c.local.carregar()).pesagens.find((p) => p.pesoKg === 500)!.id);
  await c.local.atualizarAnimal(ex.id, { numero: ex.numero, categoria: "Vaca" }, foto("ex"));
  await c.local.registrarSaida({ animais: [{ id: ex.id, pesoKg: 1 }], motivo: "venda", data: "2027-01-11" });
  const saida = (await c.local.carregar()).movimentos.find((m) => m.animalId === ex.id && m.tipo === "saida")!;
  await c.local.desfazerSaida(saida.id);
  await c.local.excluirAnimal(outroEx.id);
  expect((await c.local.contarFila()).pendentes).toBe(0);

  const b = await (await novo()).ligar();
  expect(await b.numeros()).toEqual(["9001"]);
  expect(armazem.size).toBe(0);
  await c.local.removerExemplos();
  await c.local.prepararPrimeiroUso();
  expect(await c.numeros()).toEqual(["9001"]);
  expect((await c.local.contarFila()).pendentes).toBe(0);
});

test("quem entrou na conta pela versão que apagava os exemplos recebe eles de volta uma vez", async () => {
  const c = await novo();
  await c.local.registrarEntrada(entrada("0101"));
  await c.ligar();
  const db = await openDB("meu-rebanho");
  await db.delete("config", "exemplosNaConta");
  db.close();
  await c.local.prepararPrimeiroUso();
  // O 0101 de verdade fica; o exemplo de mesmo número não entra.
  expect(await exemplos(c)).toHaveLength(13);
  await c.local.removerExemplos();
  await c.local.prepararPrimeiroUso();
  expect(await c.numeros()).toEqual(["0101"]);
});

test("sem conta nada entra na fila", async () => {
  const c = await novo();
  await c.local.registrarEntrada(entrada("1"));
  await c.sinc.sincronizar();
  expect(await c.local.contarFila()).toEqual({ pendentes: 0, recusados: 0 });
  expect(c.chamadas).toBe(0);
});

test("registros sem internet sobem depois, e chegam ao outro celular", async () => {
  const [a, b] = [await (await novo()).ligar(), await (await novo()).ligar()];
  a.online = false;
  const id = await a.local.registrarEntrada(entrada("1", { foto: foto("1") }));
  await a.local.registrarPesagem({ animalId: id, data: "2026-12-10", pesoKg: 420 });
  await a.sinc.sincronizar();
  expect(a.sinc.estado).toMatchObject({ situacao: "semInternet", pendentes: 5 });
  a.online = true;
  await a.sinc.sincronizar();
  expect(a.sinc.estado).toMatchObject({ situacao: "parado", pendentes: 0 });
  await b.sinc.sincronizar();
  expect(await b.local.carregar()).toEqual(await a.local.carregar());
  // A foto grande só vem quando alguém abre o animal.
  const fotoId = (await b.local.carregar()).animais[0].fotoId!;
  expect((await b.local.lerFoto(fotoId))?.grande).toBeUndefined();
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x" }));
  await b.local.urlDaFoto(fotoId, "grande");
  expect(await (await b.local.lerFoto(fotoId))?.grande?.text()).toBe("g-1");
});

test("valor da arroba chega ao outro celular, com o valor de cada animal", async () => {
  const a = await (await novo()).ligar();
  const ids = [
    await a.local.registrarEntrada(entrada("1", { valor: 4000, valorArroba: 300 })),
    await a.local.registrarEntrada(entrada("2")),
  ];
  await a.local.registrarSaida({
    animais: ids.map((id, i) => ({ id, valor: 4800 + i })),
    motivo: "venda",
    data: "2026-12-20",
    valorArroba: 320.5,
  });
  await a.sinc.sincronizar();
  const { movimentos } = await (await (await novo()).ligar()).local.carregar();
  expect(movimentos.map((m) => [m.tipo, m.valor, m.valorArroba]).sort()).toEqual([
    ["entrada", undefined, undefined],
    ["entrada", 4000, 300],
    ["saida", 4800, 320.5],
    ["saida", 4801, 320.5],
  ]);
});

test("resposta perdida: repete o envio sem duplicar", async () => {
  const c = await (await novo()).ligar();
  await c.local.registrarEntrada(entrada("1"));
  c.perderResposta = 1;
  await c.sinc.sincronizar();
  expect(c.sinc.estado.pendentes).toBe(3);
  await c.sinc.sincronizar();
  expect(c.sinc.estado.pendentes).toBe(0);
  const b = await (await novo()).ligar();
  const e = await b.local.carregar();
  expect([e.animais.length, e.movimentos.length, e.pesagens.length]).toEqual([1, 1, 1]);
});

test("mudança feita durante o envio não se perde", async () => {
  const c = await (await novo()).ligar();
  const id = await c.local.registrarEntrada(entrada("1"));
  c.durante = () => c.local.atualizarAnimal(id, { numero: "1-B", categoria: "Boi" });
  await c.sinc.sincronizar();
  expect(await c.numeros()).toEqual(["1-B"]);
  await c.sinc.sincronizar();
  const b = await (await novo()).ligar();
  expect(await b.numeros()).toEqual(["1-B"]);
});

test("os dois registram a saída do mesmo boi sem internet: fica uma só nos dois", async () => {
  const a = await (await novo()).ligar();
  const id = await a.local.registrarEntrada(entrada("1"));
  await a.sinc.sincronizar();
  const b = await (await novo()).ligar();
  await a.local.registrarSaida({ animais: [{ id, pesoKg: 450 }], motivo: "venda", data: "2026-12-20" });
  await b.local.registrarSaida({ animais: [{ id, pesoKg: 460 }], motivo: "abate", data: "2026-12-21" });
  await a.sinc.sincronizar();
  await b.sinc.sincronizar();
  const [ea, eb] = [await a.local.carregar(), await b.local.carregar()];
  expect(eb.movimentos.filter((m) => m.tipo === "saida").map((m) => m.motivo)).toEqual(["venda"]);
  expect(eb.pesagens.map((p) => p.pesoKg).sort()).toEqual([400, 450]);
  const porId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id);
  expect(eb.movimentos.sort(porId)).toEqual(ea.movimentos.sort(porId));
});

test("excluir um animal tira dos outros celulares, com fotos", async () => {
  const a = await (await novo()).ligar();
  const id = await a.local.registrarEntrada(entrada("1", { foto: foto("1") }));
  await a.sinc.sincronizar();
  const b = await (await novo()).ligar();
  await a.local.excluirAnimal(id);
  await a.sinc.sincronizar();
  await b.sinc.sincronizar();
  const e = await b.local.carregar();
  expect([e.animais, e.movimentos, e.pesagens]).toEqual([[], [], []]);
  expect(armazem.size).toBe(0);
});

test("trocar a foto em um celular não apaga a que o outro ainda usa", async () => {
  const a = await (await novo()).ligar();
  const id = await a.local.registrarEntrada(entrada("1", { foto: foto("velha") }));
  await a.sinc.sincronizar();
  const b = await (await novo()).ligar();
  await a.local.atualizarAnimal(id, { numero: "1", categoria: "Boi" }, foto("nova"));
  await new Promise((ok) => setTimeout(ok, 5));
  await b.local.atualizarAnimal(id, { numero: "1", categoria: "Boi", lote: "Fundo" });
  await a.sinc.sincronizar();
  await b.sinc.sincronizar();
  await a.sinc.sincronizar();
  const { fotoId } = (await a.local.carregar()).animais[0];
  expect(await (await a.local.lerFoto(fotoId!))?.mini?.text()).toBe("m-velha");
});

test("restaurar uma cópia troca a fazenda inteira nos dois celulares, mesmo após exclusões", async () => {
  const a = await (await novo()).ligar();
  const id = await a.local.registrarEntrada(entrada("1", { foto: foto("1") }));
  await a.sinc.sincronizar();
  const b = await (await novo()).ligar();
  vi.stubGlobal(
    "FileReader",
    class {
      result = "";
      onload?: () => void;
      readAsDataURL(blob: Blob) {
        void blob.arrayBuffer().then((x) => {
          this.result = `data:image/jpeg;base64,${Buffer.from(x).toString("base64")}`;
          this.onload?.();
        });
      }
    }
  );
  const copia = await a.local.exportarBackup();
  await a.local.excluirAnimal(id);
  await a.local.registrarEntrada(entrada("2"));
  await a.sinc.sincronizar();
  await a.local.importarBackup(copia);
  await a.sinc.sincronizar();
  await b.sinc.sincronizar();
  expect(await b.numeros()).toEqual(["1"]);
  const e = await b.local.carregar();
  expect([e.movimentos.length, e.pesagens.length]).toEqual([1, 1]);
  expect(await (await b.local.lerFoto(e.animais[0].fotoId!))?.mini?.text()).toBe("m-1");
});

test("rebanho grande sobe em partes, com animais antes do que depende deles", async () => {
  const c = await novo();
  for (let i = 0; i < 350; i++) await c.local.registrarEntrada(entrada(String(i)));
  await c.ligar();
  expect(c.chamadas).toBe(4);
  expect(c.sinc.estado).toMatchObject({ situacao: "parado", pendentes: 0, recusados: 0 });
  const b = await (await novo()).ligar();
  const e = await b.local.carregar();
  expect([e.animais.length, e.movimentos.length, e.pesagens.length]).toEqual([350, 350, 350]);
}, 60_000);

test("registro que a nuvem recusa fica no aparelho e não trava os outros", async () => {
  const c = await (await novo()).ligar();
  const id = await c.local.registrarEntrada(entrada("1"));
  await c.local.registrarPesagem({ animalId: id, data: "2026-12-32", pesoKg: 1 });
  await c.sinc.sincronizar();
  expect(c.sinc.estado).toMatchObject({ situacao: "parado", pendentes: 0, recusados: 1 });
  expect((await c.local.carregar()).pesagens.length).toBe(2);
});

test("entrar em outra fazenda só depois de enviar os registros da primeira", async () => {
  const outroDono = crypto.randomUUID();
  const f2 = await banco.chamar(outroDono, "criar_fazenda", { p_nome: "Outra" });
  const c = await (await novo()).ligar();
  c.online = false;
  await c.local.registrarEntrada(entrada("1"));
  await expect(c.ligar(f2.id)).rejects.toThrow("ainda não foram enviados");
  expect(await c.numeros()).toEqual(["1"]);
  c.online = true;
  await c.sinc.sincronizar();
  await c.local.ligarConta({ usuario: "x", fazendaId: f2.id, codigoConvite: "Y" });
  expect(await c.numeros()).toEqual([]);
  expect((await c.local.carregar()).pesagens).toEqual([]);
  expect((await c.local.contarFila()).pendentes).toBe(0);
});

test("sair fecha o app neste aparelho, mesmo sem internet, e entrar de novo não perde nada", async () => {
  const c = new Celular();
  await c.abrir();
  await c.ligar();
  await c.local.registrarEntrada(entrada("77"));
  await c.local.encerrarConta();
  c.online = false;
  await c.sinc.sincronizar();
  expect(c.sinc.estado).toMatchObject({ situacao: "semSessao", conta: { encerrada: true } });
  c.online = true;
  await c.ligar();
  await c.sinc.sincronizar();
  expect(c.sinc.estado.conta?.encerrada).toBeUndefined();
  expect(c.sinc.estado).toMatchObject({ situacao: "parado", pendentes: 0 });
  expect((await c.local.carregar()).animais.some((a) => a.numero === "77")).toBe(true);
});
