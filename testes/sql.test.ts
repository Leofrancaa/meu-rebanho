import { beforeAll, beforeEach, expect, test } from "vitest";
import { bancoDeTeste, type BancoDeTeste } from "./banco";

const u = () => crypto.randomUUID();
let banco: BancoDeTeste;
let leo: string, tio: string, fazenda: string;

const animal = (id: string, extra = {}) => ({
  id,
  numero: "0042",
  categoria: "Boi",
  criadoEm: 1,
  atualizadoEm: 1000,
  ...extra,
});
const saida = (id: string, animalId: string) => ({
  id,
  animalId,
  tipo: "saida",
  motivo: "venda",
  data: "2026-12-01",
  criadoEm: 2,
});
const sinc = (quem: string, mudancas: object, desde = 0, f = fazenda) =>
  banco.chamar(quem, "sincronizar", { p_fazenda: f, p_desde: desde, p_mudancas: mudancas });

beforeAll(async () => {
  banco = await bancoDeTeste();
}, 30_000);

beforeEach(async () => {
  [leo, tio] = [u(), u()];
  const f = await banco.chamar(leo, "criar_fazenda", { p_nome: " Boa Vista " });
  fazenda = f.id;
  expect(f.nome).toBe("Boa Vista");
  await banco.chamar(tio, "entrar_na_fazenda", { p_codigo: f.codigoConvite.toLowerCase() });
});

test("criar de novo devolve a mesma fazenda", async () => {
  expect((await banco.chamar(leo, "criar_fazenda", { p_nome: "Outra" })).id).toBe(fazenda);
});

test("quem não participa não lê, não grava e não toca nas tabelas", async () => {
  const intruso = u();
  await expect(sinc(intruso, {})).rejects.toThrow("não participa");
  await expect(sinc(intruso, { animais: [animal(u())] })).rejects.toThrow("não participa");
  await expect(banco.chamar(null, "criar_fazenda", { p_nome: "x" })).rejects.toThrow("Entre na sua conta");
  await expect(banco.chamar(intruso, "entrar_na_fazenda", { p_codigo: "ERRADO" })).rejects.toThrow("Código");
  for (const t of ["fazendas", "membros", "animais", "movimentos", "pesagens"])
    await expect(banco.como(leo, `select * from public.${t}`)).rejects.toThrow("permission denied");
  await banco.pg.exec("set role anonymous");
  await expect(banco.pg.query("select public.minha_fazenda()")).rejects.toThrow("permission denied");
  await banco.pg.exec("reset role");
});

test("o mesmo id em outra fazenda não alcança a linha original", async () => {
  const id = u();
  await sinc(leo, { animais: [animal(id)] });
  const outro = u();
  const f2 = (await banco.chamar(outro, "criar_fazenda", { p_nome: "" })).id;
  await sinc(outro, { animais: [animal(id, { numero: "666", atualizadoEm: 9999 })] }, 0, f2);
  await sinc(outro, { animais: [{ id, excluido: true }] }, 0, f2);
  expect((await sinc(leo, {})).animais[0].numero).toBe("0042");
});

test("devolve só o que mudou e com o formato do app", async () => {
  const esperado = {
    id: u(),
    numero: "0042",
    categoria: "Boi",
    raca: "Nelore",
    fotoId: u(),
    criadoEm: 1,
  };
  const p = { id: u(), animalId: esperado.id, data: "2026-12-01", pesoKg: 412.5, criadoEm: 3 };
  const r = await sinc(leo, { animais: [{ ...esperado, atualizadoEm: 1000 }], pesagens: [p] });
  const lido = await sinc(tio, {});
  expect(lido.animais).toEqual([esperado]);
  expect(lido.pesagens).toEqual([p]);
  const vazio = await sinc(tio, {}, r.versao);
  expect(vazio.versao).toBe(r.versao);
  expect(vazio.animais).toEqual([]);
});

test("vale a edição mais recente, e quem perdeu recebe a correta de volta", async () => {
  const id = u();
  await sinc(leo, { animais: [animal(id)] });
  const { versao } = await sinc(leo, { animais: [animal(id, { lote: "novo", atualizadoEm: 3000 })] });
  const r = await sinc(tio, { animais: [animal(id, { lote: "velho", atualizadoEm: 2000 })] }, versao);
  expect(r.animais[0].lote).toBe("novo");
  const semLote = await sinc(tio, { animais: [animal(id, { atualizadoEm: 4000 })] });
  expect(semLote.animais[0].lote).toBeUndefined();
});

test("relógio adiantado não trava o animal", async () => {
  const id = u();
  await sinc(leo, { animais: [animal(id, { atualizadoEm: Date.now() + 1e12 })] });
  await new Promise((ok) => setTimeout(ok, 5));
  const r = await sinc(tio, { animais: [animal(id, { lote: "x", atualizadoEm: Date.now() + 1e9 })] });
  expect(r.animais[0].lote).toBe("x");
});

test("excluir ganha de editar e leva pesagens e movimentos, até os que chegam depois", async () => {
  const id = u();
  const [p1, p2, m1] = [u(), u(), u()];
  const p = (pid: string) => ({ id: pid, animalId: id, data: "2026-12-01", pesoKg: 400, criadoEm: 1 });
  await sinc(leo, { animais: [animal(id)], pesagens: [p(p1)] });
  await sinc(leo, { animais: [{ id, excluido: true }] });
  const r = await sinc(tio, {
    animais: [animal(id, { atualizadoEm: 9000 })],
    pesagens: [p(p2)],
    movimentos: [saida(m1, id)],
  });
  expect(r.animais).toEqual([{ id, excluido: true }]);
  expect(r.pesagens.map((x: { excluido: boolean }) => x.excluido)).toEqual([true, true]);
  expect(r.movimentos).toEqual([{ id: m1, excluido: true }]);
});

test("a segunda saída do mesmo animal volta excluída, com a pesagem dela", async () => {
  const id = u();
  const [m1, m2, m3, p2] = [u(), u(), u(), u()];
  await sinc(leo, { animais: [animal(id)], movimentos: [saida(m1, id)] });
  const pesagem = { id: p2, animalId: id, movimentoId: m2, data: "2026-12-01", pesoKg: 1, criadoEm: 1 };
  const r = await sinc(tio, { movimentos: [saida(m2, id)], pesagens: [pesagem] });
  expect(r.movimentos).toContainEqual({ id: m2, excluido: true });
  expect(r.pesagens).toEqual([{ id: p2, excluido: true }]);
  // Desfazer e registrar outra no mesmo envio é válido.
  const r2 = await sinc(leo, { movimentos: [saida(m3, id), { id: m1, excluido: true }] }, r.versao);
  expect(r2.movimentos.find((m: { id: string }) => m.id === m3).tipo).toBe("saida");
});

test("linha com defeito é recusada sem derrubar as outras; repetir o envio não duplica", async () => {
  const [bom, ruim, p] = [u(), u(), u()];
  const envio = {
    animais: [animal(ruim, { categoria: "Cavalo" }), animal(bom)],
    pesagens: [{ id: p, animalId: bom, data: "2026-02-31", pesoKg: 1, criadoEm: 1 }],
  };
  for (let i = 0; i < 2; i++) {
    const r = await sinc(leo, envio);
    expect(r.animais.map((a: { id: string }) => a.id)).toEqual([bom]);
    expect(r.recusados.map((x: { id: string }) => x.id)).toEqual([ruim, p]);
  }
});

test("nome da fazenda: vale o mais recente", async () => {
  await sinc(leo, { nomeFazenda: { nome: "B", em: 5000 } });
  expect((await sinc(tio, { nomeFazenda: { nome: "A", em: 4000 } })).nomeFazenda).toBe("B");
});
