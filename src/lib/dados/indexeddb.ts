import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from "idb";
import { formatarData, normalizar } from "../formato";
import {
  CATEGORIAS,
  MOTIVOS_ENTRADA,
  MOTIVOS_SAIDA,
  type Animal,
  type DadosAnimal,
  type Dia,
  type Estado,
  type FotoPronta,
  type Movimento,
  type NovaEntrada,
  type NovaSaida,
  type Pesagem,
  type TamanhoFoto,
} from "../tipos";
import { criarExemplos } from "./exemplos";
import type { Excluido, Mudancas, Novidades } from "./nuvem";
import { ErroDeRegra, type Repositorio } from "./repositorio";

/** Uma foto que veio da nuvem pode ter só um dos tamanhos. */
interface Foto extends Partial<FotoPronta> {
  id: string;
}

/** A conta e a fazenda a que este aparelho está ligado. */
export interface Conta {
  usuario: string;
  fazendaId: string;
  codigoConvite: string;
  /** A pessoa tocou em "Sair". Vale também sem internet. */
  encerrada?: boolean;
}

/** Algo que mudou no aparelho e ainda não foi para a nuvem. A linha em si fica na tabela dela. */
interface Pendente {
  /** "tabela/id", para cada linha entrar na fila uma vez só. */
  chave: string;
  tabela: "animais" | "pesagens" | "movimentos" | "fotos" | "nomeFazenda";
  id: string;
  excluido: boolean;
  em: number;
  /** Muda a cada gravação: mostra se a linha mudou de novo durante o envio. */
  marca: string;
  /** Motivo da nuvem para não aceitar. Sai da fila até a linha mudar. */
  recusado?: string;
}

export interface Lote {
  fazendaId: string;
  versao: number;
  mudancas: Mudancas;
  enviados: Pendente[];
  resta: boolean;
}

interface Esquema extends DBSchema {
  animais: { key: string; value: Animal };
  pesagens: { key: string; value: Pesagem; indexes: { animalId: string } };
  movimentos: { key: string; value: Movimento; indexes: { animalId: string } };
  fotos: { key: string; value: Foto };
  config: { key: string; value: string };
  pendentes: { key: string; value: Pendente };
}

const TABELAS = ["animais", "pesagens", "movimentos", "fotos", "config", "pendentes"] as const;
/** Na ordem em que precisam chegar ao banco. */
const SINCRONIZADAS = ["animais", "movimentos", "pesagens"] as const;
type Tabela = (typeof TABELAS)[number];
type Transacao = IDBPTransaction<Esquema, Tabela[], "readwrite">;

const FORMATO_BACKUP = "meu-rebanho";
/** Lembra que os exemplos já apareceram, para não voltarem depois de apagados. */
const EXEMPLOS_MOSTRADOS = "exemplosMostrados";
/** A primeira versão com nuvem apagava os exemplos ao entrar na conta. Ausente, eles voltam uma vez. */
const EXEMPLOS_NA_CONTA = "exemplosNaConta";
const CONTA = "conta";
/** Última versão da fazenda que este aparelho recebeu. */
const VERSAO = "versao";
const novoId = () => crypto.randomUUID();

const foiExcluido = (linha: { id: string }): linha is Excluido => "excluido" in linha;

/** Uma transação em que cada mudança também entra na fila da nuvem, se houver conta. */
class Gravacao {
  constructor(
    readonly tx: Transacao,
    private ligado: boolean
  ) {}

  /** Animais de exemplo ficam só no aparelho: nada deles entra na fila. */
  para(animal?: Animal) {
    return animal?.exemplo ? new Gravacao(this.tx, false) : this;
  }

  async salvar<T extends (typeof SINCRONIZADAS)[number] | "fotos">(tabela: T, valor: Esquema[T]["value"]) {
    await (this.tx.objectStore(tabela) as { put(v: unknown): Promise<unknown> }).put(valor);
    await this.marcar(tabela, valor.id, false);
  }

  async apagar(tabela: (typeof SINCRONIZADAS)[number] | "fotos", id: string) {
    await this.tx.objectStore(tabela).delete(id);
    await this.marcar(tabela, id, true);
  }

  async salvarNomeFazenda(nome: string) {
    await this.tx.objectStore("config").put(nome, "nomeFazenda");
    await this.marcar("nomeFazenda", "", false);
  }

  async marcar(tabela: Pendente["tabela"], id: string, excluido: boolean) {
    if (!this.ligado) return;
    await this.tx
      .objectStore("pendentes")
      .put({ chave: `${tabela}/${id}`, tabela, id, excluido, em: Date.now(), marca: novoId() });
  }
}

/** Guarda tudo no próprio aparelho, dentro do navegador. */
export class RepositorioIndexedDB implements Repositorio {
  private conexao?: Promise<IDBPDatabase<Esquema>>;
  private urls = new Map<string, string>();
  /** Procura na nuvem uma foto que não está no aparelho. */
  buscarFoto?: (fotoId: string, tamanho: TamanhoFoto) => Promise<Blob | null>;

  private db() {
    this.conexao ??= openDB<Esquema>("meu-rebanho", 2, {
      upgrade(db, versaoAntiga) {
        // Quem já usava o app só ganha a tabela nova; o resto não é tocado.
        db.createObjectStore("pendentes", { keyPath: "chave" });
        if (versaoAntiga >= 1) return;
        db.createObjectStore("animais", { keyPath: "id" });
        db.createObjectStore("pesagens", { keyPath: "id" }).createIndex("animalId", "animalId");
        db.createObjectStore("movimentos", { keyPath: "id" }).createIndex("animalId", "animalId");
        db.createObjectStore("fotos", { keyPath: "id" });
        db.createObjectStore("config");
      },
      terminated: () => {
        this.conexao = undefined;
      },
      // Uma versão mais nova do app abriu em outra aba: libera o banco para ela.
      blocking: (_atual, _nova, evento) => {
        this.conexao = undefined;
        (evento.target as IDBDatabase).close();
      },
    });
    this.conexao.catch(() => {
      this.conexao = undefined;
    });
    return this.conexao;
  }

  /** Executa tudo em uma transação só: qualquer erro desfaz o conjunto. */
  private async gravar<T>(acao: (g: Gravacao) => Promise<T>): Promise<T> {
    const db = await this.db();
    const tx = db.transaction([...TABELAS], "readwrite");
    try {
      const resultado = await acao(new Gravacao(tx, Boolean(await tx.objectStore("config").get(CONTA))));
      await tx.done;
      return resultado;
    } catch (erro) {
      tx.done.catch(() => {});
      try {
        tx.abort();
      } catch {
        // A transação já tinha sido encerrada pelo navegador.
      }
      if (erro instanceof DOMException && erro.name === "QuotaExceededError")
        throw new ErroDeRegra("O aparelho está sem espaço para salvar.");
      throw erro;
    }
  }

  async carregar(): Promise<Estado> {
    const tx = (await this.db()).transaction(["animais", "pesagens", "movimentos", "config"]);
    const [animais, pesagens, movimentos, nomeFazenda] = await Promise.all([
      tx.objectStore("animais").getAll(),
      tx.objectStore("pesagens").getAll(),
      tx.objectStore("movimentos").getAll(),
      tx.objectStore("config").get("nomeFazenda"),
    ]);
    return { animais, pesagens, movimentos, nomeFazenda: nomeFazenda ?? "" };
  }

  async salvarNomeFazenda(nome: string) {
    await this.gravar((g) => g.salvarNomeFazenda(nome.trim()));
  }

  /** Dois animais no rebanho não podem ter o mesmo brinco; quem saiu libera o número. */
  private async exigirNumeroLivre(tx: Transacao, numero: string, ignorarId?: string) {
    const [animais, movimentos] = await Promise.all([
      tx.objectStore("animais").getAll(),
      tx.objectStore("movimentos").getAll(),
    ]);
    const sairam = new Set(movimentos.filter((m) => m.tipo === "saida").map((m) => m.animalId));
    const alvo = normalizar(numero);
    const igual = animais.find((a) => a.id !== ignorarId && !sairam.has(a.id) && normalizar(a.numero) === alvo);
    if (igual?.exemplo)
      throw new ErroDeRegra(`O número ${numero} é de um animal de exemplo. Apague os exemplos na tela inicial.`);
    if (igual) throw new ErroDeRegra(`Já existe um animal no rebanho com o número ${numero}.`);
  }

  async registrarEntrada(e: NovaEntrada) {
    return this.gravar(async (g) => {
      const { tx } = g;
      const numero = e.numero.trim();
      await this.exigirNumeroLivre(tx, numero);
      const criadoEm = Date.now();
      const animal: Animal = {
        id: novoId(),
        numero,
        categoria: e.categoria,
        raca: e.raca,
        lote: e.lote,
        observacao: e.observacao,
        fotoId: e.foto && novoId(),
        criadoEm,
      };
      const movimentoId = novoId();
      if (e.foto && animal.fotoId) await g.salvar("fotos", { id: animal.fotoId, ...e.foto });
      await g.salvar("animais", animal);
      await g.salvar("movimentos", {
        id: movimentoId,
        animalId: animal.id,
        tipo: "entrada",
        motivo: e.motivo,
        data: e.data,
        pesoKg: e.pesoKg,
        valor: e.valor,
        valorArroba: e.valorArroba,
        criadoEm,
      });
      await g.salvar("pesagens", {
        id: novoId(),
        animalId: animal.id,
        data: e.data,
        pesoKg: e.pesoKg,
        criadoEm,
        movimentoId,
      });
      return animal.id;
    });
  }

  async registrarSaida(s: NovaSaida) {
    await this.gravar(async (g) => {
      const { tx } = g;
      const criadoEm = Date.now();
      for (const { id, pesoKg, valor } of s.animais) {
        const animal = await tx.objectStore("animais").get(id);
        if (!animal) throw new ErroDeRegra("Animal não encontrado.");
        const movimentos = await tx.objectStore("movimentos").index("animalId").getAll(id);
        if (movimentos.some((m) => m.tipo === "saida"))
          throw new ErroDeRegra(`O animal ${animal.numero} já teve a saída registrada.`);
        const entrada = movimentos.find((m) => m.tipo === "entrada");
        if (entrada && s.data < entrada.data)
          throw new ErroDeRegra(`O animal ${animal.numero} só entrou em ${formatarData(entrada.data)}.`);

        const movimentoId = novoId();
        const doAnimal = g.para(animal);
        await doAnimal.salvar("movimentos", {
          id: movimentoId,
          animalId: id,
          tipo: "saida",
          motivo: s.motivo,
          data: s.data,
          pesoKg,
          valor,
          valorArroba: s.valorArroba,
          observacao: s.observacao,
          criadoEm,
        });
        if (pesoKg !== undefined)
          await doAnimal.salvar("pesagens", { id: novoId(), animalId: id, data: s.data, pesoKg, criadoEm, movimentoId });
      }
    });
  }

  async desfazerSaida(movimentoId: string) {
    await this.gravar(async (g) => {
      const { tx } = g;
      const mov = await tx.objectStore("movimentos").get(movimentoId);
      if (mov?.tipo !== "saida") throw new ErroDeRegra("Saída não encontrada.");
      const animal = await tx.objectStore("animais").get(mov.animalId);
      if (!animal) throw new ErroDeRegra("Animal não encontrado.");
      await this.exigirNumeroLivre(tx, animal.numero, animal.id);
      const doAnimal = g.para(animal);
      await doAnimal.apagar("movimentos", movimentoId);
      const pesagens = await tx.objectStore("pesagens").index("animalId").getAll(animal.id);
      for (const p of pesagens)
        if (p.movimentoId === movimentoId) await doAnimal.apagar("pesagens", p.id);
    });
  }

  async registrarPesagem(p: { animalId: string; data: Dia; pesoKg: number }) {
    await this.gravar(async (g) => {
      const { tx } = g;
      const animal = await tx.objectStore("animais").get(p.animalId);
      if (!animal) throw new ErroDeRegra("Animal não encontrado.");
      const movimentos = await tx.objectStore("movimentos").index("animalId").getAll(p.animalId);
      const entrada = movimentos.find((m) => m.tipo === "entrada");
      if (entrada && p.data < entrada.data)
        throw new ErroDeRegra(`Este animal só entrou em ${formatarData(entrada.data)}.`);
      await g.para(animal).salvar("pesagens", { id: novoId(), criadoEm: Date.now(), ...p });
    });
  }

  async excluirPesagem(id: string) {
    await this.gravar(async (g) => {
      const pesagem = await g.tx.objectStore("pesagens").get(id);
      if (!pesagem) return;
      await g.para(await g.tx.objectStore("animais").get(pesagem.animalId)).apagar("pesagens", id);
    });
  }

  async atualizarAnimal(id: string, dados: DadosAnimal, foto?: FotoPronta | null) {
    await this.gravar(async (g) => {
      const { tx } = g;
      const atual = await tx.objectStore("animais").get(id);
      if (!atual) throw new ErroDeRegra("Animal não encontrado.");
      const movimentos = await tx.objectStore("movimentos").index("animalId").getAll(id);
      const numero = dados.numero.trim();
      if (!movimentos.some((m) => m.tipo === "saida")) await this.exigirNumeroLivre(tx, numero, id);

      let fotoId = atual.fotoId;
      if (foto !== undefined) {
        // Na nuvem a antiga fica: outro aparelho pode ter editado o animal depois, ainda com ela.
        if (fotoId) await tx.objectStore("fotos").delete(fotoId);
        fotoId = foto ? novoId() : undefined;
        if (foto && fotoId) await g.para(atual).salvar("fotos", { id: fotoId, ...foto });
      }
      await g.para(atual).salvar("animais", { ...atual, ...dados, numero, fotoId });
    });
  }

  private async apagarAnimal(gravacao: Gravacao, animal: Animal) {
    const g = gravacao.para(animal);
    const { tx } = g;
    for (const tabela of ["pesagens", "movimentos"] as const) {
      const ids = await tx.objectStore(tabela).index("animalId").getAllKeys(animal.id);
      for (const id of ids) await g.apagar(tabela, id);
    }
    if (animal.fotoId) await g.apagar("fotos", animal.fotoId);
    await g.apagar("animais", animal.id);
  }

  async excluirAnimal(id: string) {
    await this.gravar(async (g) => {
      const { tx } = g;
      const animal = await tx.objectStore("animais").get(id);
      if (animal) await this.apagarAnimal(g, animal);
    });
  }

  async urlDaFoto(fotoId: string, tamanho: TamanhoFoto) {
    const chave = `${fotoId}/${tamanho}`;
    const pronta = this.urls.get(chave);
    if (pronta) return pronta;
    const foto = await (await this.db()).get("fotos", fotoId);
    const blob = foto?.[tamanho] ?? (await this.buscarFoto?.(fotoId, tamanho));
    if (!blob) {
      // Sem internet, a miniatura serve no lugar da foto grande, mas só desta vez.
      const outra = foto?.mini ?? foto?.grande;
      return outra ? URL.createObjectURL(outra) : null;
    }
    // Outra chamada pode ter criado o endereço enquanto esta lia o banco.
    const url = this.urls.get(chave) ?? URL.createObjectURL(blob);
    this.urls.set(chave, url);
    return url;
  }

  async exportarBackup() {
    const estado = await this.carregar();
    const db = await this.db();
    // Montado em pedaços para não segurar todas as fotos em um texto só.
    const partes: BlobPart[] = [
      `{"formato":"${FORMATO_BACKUP}","versao":1,"geradoEm":${JSON.stringify(new Date().toISOString())},"estado":`,
      JSON.stringify(estado),
      `,"fotos":[`,
    ];
    let primeira = true;
    for (const id of await db.getAllKeys("fotos")) {
      const foto = await db.get("fotos", id);
      if (foto && !foto.grande) foto.grande = (await this.buscarFoto?.(id, "grande")) ?? undefined;
      const algum = foto?.grande ?? foto?.mini;
      if (!foto || !algum) continue;
      const [grande, mini] = await Promise.all([paraDataUrl(foto.grande ?? algum), paraDataUrl(foto.mini ?? algum)]);
      partes.push(new Blob([(primeira ? "" : ",") + JSON.stringify({ id, grande, mini })]));
      primeira = false;
    }
    partes.push("]}");
    return new Blob(partes, { type: "application/json" });
  }

  async importarBackup(arquivo: Blob) {
    const backup = await lerBackup(arquivo);
    const fotos: Foto[] = [];
    for (const f of backup.fotos)
      fotos.push({ id: f.id, grande: deDataUrl(f.grande), mini: deDataUrl(f.mini) });

    // Os ids são trocados: na nuvem, os que forem apagados aqui não podem voltar a existir.
    const ids = new Map<string, string>();
    const trocar = (id: string) => {
      const novo = ids.get(id) ?? novoId();
      ids.set(id, novo);
      return novo;
    };

    await this.gravar(async (g) => {
      for (const a of await g.tx.objectStore("animais").getAll()) await this.apagarAnimal(g, a);

      const { animais, pesagens, movimentos, nomeFazenda } = backup.estado;
      const donos = new Map(animais.map((a) => [a.id, a]));
      const daFoto = new Map(animais.map((a) => [a.fotoId, a]));
      for (const f of fotos)
        if (daFoto.has(f.id)) await g.para(daFoto.get(f.id)).salvar("fotos", { ...f, id: trocar(f.id) });
      for (const a of animais)
        await g.para(a).salvar("animais", { ...a, id: trocar(a.id), fotoId: a.fotoId && trocar(a.fotoId) });
      for (const m of movimentos)
        if (donos.has(m.animalId))
          await g
            .para(donos.get(m.animalId))
            .salvar("movimentos", { ...m, id: trocar(m.id), animalId: trocar(m.animalId) });
      for (const p of pesagens)
        if (donos.has(p.animalId))
          await g.para(donos.get(p.animalId)).salvar("pesagens", {
            ...p,
            id: trocar(p.id),
            animalId: trocar(p.animalId),
            movimentoId: p.movimentoId && trocar(p.movimentoId),
          });
      await g.salvarNomeFazenda(nomeFazenda);
      await g.tx.objectStore("config").put("sim", EXEMPLOS_MOSTRADOS);
    });
    this.esquecerUrls();
  }

  private esquecerUrls() {
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  async prepararPrimeiroUso() {
    const db = await this.db();
    if ((await db.get("config", CONTA)) && !(await db.get("config", EXEMPLOS_NA_CONTA))) {
      await this.porExemplos();
      await db.put("config", "sim", EXEMPLOS_NA_CONTA);
    }
    if (await db.get("config", EXEMPLOS_MOSTRADOS)) return;
    if ((await db.count("animais")) === 0) await this.incluirExemplos();
    await db.put("config", "sim", EXEMPLOS_MOSTRADOS);
  }

  async incluirExemplos() {
    if ((await (await this.db()).count("animais")) > 0)
      throw new ErroDeRegra("Os exemplos só podem ser incluídos com o rebanho vazio.");
    await this.porExemplos();
  }

  /** Inclui os exemplos cujo número não está em uso. Eles não entram na fila da nuvem. */
  private async porExemplos() {
    const { animais, pesagens, movimentos, fotos } = await criarExemplos();
    await this.gravar(async ({ tx }) => {
      const atuais = await tx.objectStore("animais").getAll();
      if (atuais.some((a) => a.exemplo)) return;
      const usados = new Set(atuais.map((a) => normalizar(a.numero)));
      const novos = animais.filter((a) => !usados.has(normalizar(a.numero)));
      const ids = new Set(novos.map((a) => a.id));
      const idsFotos = new Set(novos.map((a) => a.fotoId));
      for (const a of novos) await tx.objectStore("animais").put(a);
      for (const p of pesagens) if (ids.has(p.animalId)) await tx.objectStore("pesagens").put(p);
      for (const m of movimentos) if (ids.has(m.animalId)) await tx.objectStore("movimentos").put(m);
      for (const f of fotos) if (idsFotos.has(f.id)) await tx.objectStore("fotos").put(f);
    });
  }

  async removerExemplos() {
    await this.gravar(async (g) => {
      for (const a of await g.tx.objectStore("animais").getAll()) if (a.exemplo) await this.apagarAnimal(g, a);
    });
  }

  // Daqui para baixo, o que o Sincronizador usa.

  async conta(): Promise<Conta | null> {
    const conta = await (await this.db()).get("config", CONTA);
    return conta ? JSON.parse(conta) : null;
  }

  /**
   * Liga este aparelho a uma fazenda da nuvem. O que já estava cadastrado aqui entra
   * na fila e se soma ao que a fazenda tiver. Os exemplos continuam só no aparelho.
   */
  async ligarConta(conta: Conta) {
    await this.gravar(async ({ tx }) => {
      const config = tx.objectStore("config");
      const texto = await config.get(CONTA);
      const anterior: Conta | null = texto ? JSON.parse(texto) : null;
      if (anterior?.fazendaId !== conta.fazendaId) {
        if (anterior) {
          // Tudo daqui é da outra fazenda e já está na nuvem.
          if ((await tx.objectStore("pendentes").count()) > 0)
            throw new ErroDeRegra(
              `Este aparelho tem registros de outra fazenda que ainda não foram enviados. Entre com o usuário ${anterior.usuario} para enviar.`
            );
          const semFila = new Gravacao(tx, false);
          for (const a of await tx.objectStore("animais").getAll())
            if (!a.exemplo) await this.apagarAnimal(semFila, a);
        }
        const g = new Gravacao(tx, true);
        for (const a of await tx.objectStore("animais").getAll()) {
          if (a.exemplo) continue;
          await g.marcar("animais", a.id, false);
          if (a.fotoId) await g.marcar("fotos", a.fotoId, false);
          for (const t of ["movimentos", "pesagens"] as const)
            for (const id of await tx.objectStore(t).index("animalId").getAllKeys(a.id)) await g.marcar(t, id, false);
        }
        await config.put("sim", EXEMPLOS_NA_CONTA);
        await config.put("0", VERSAO);
        await config.put("sim", EXEMPLOS_MOSTRADOS);
      }
      await config.put(JSON.stringify(conta), CONTA);
    });
    this.esquecerUrls();
  }

  async encerrarConta() {
    const conta = await this.conta();
    if (conta) await (await this.db()).put("config", JSON.stringify({ ...conta, encerrada: true }), CONTA);
  }

  async contarFila() {
    const fila = await (await this.db()).getAll("pendentes");
    const recusados = fila.filter((p) => p.recusado).length;
    return { pendentes: fila.length - recusados, recusados };
  }

  async lerFila(limite: number): Promise<Lote | null> {
    const tx = (await this.db()).transaction(TABELAS);
    const [conta, versao, nome, todos] = await Promise.all([
      tx.objectStore("config").get(CONTA),
      tx.objectStore("config").get(VERSAO),
      tx.objectStore("config").get("nomeFazenda"),
      tx.objectStore("pendentes").getAll(),
    ]);
    if (!conta) return null;
    // Exclusões antes, e animais antes do que depende deles, também entre um lote e outro.
    const ordem = (p: Pendente) =>
      (p.excluido ? 0 : 10) + (SINCRONIZADAS as readonly string[]).indexOf(p.tabela);
    const fila = todos.filter((p) => !p.recusado && p.tabela !== "fotos").sort((a, b) => ordem(a) - ordem(b));
    const enviados = fila.slice(0, limite);
    const mudancas: Mudancas = { animais: [], movimentos: [], pesagens: [] };
    for (const p of enviados) {
      if (p.tabela === "nomeFazenda") mudancas.nomeFazenda = { nome: nome ?? "", em: p.em };
      else if (p.tabela === "fotos") continue;
      else if (p.excluido) mudancas[p.tabela].push({ id: p.id, excluido: true });
      else if (p.tabela === "animais") {
        const a = await tx.objectStore("animais").get(p.id);
        if (a) mudancas.animais.push({ ...a, atualizadoEm: p.em });
      } else if (p.tabela === "movimentos") {
        const m = await tx.objectStore("movimentos").get(p.id);
        if (m) mudancas.movimentos.push(m);
      } else {
        const pesagem = await tx.objectStore("pesagens").get(p.id);
        if (pesagem) mudancas.pesagens.push(pesagem);
      }
    }
    return {
      fazendaId: (JSON.parse(conta) as Conta).fazendaId,
      versao: Number(versao ?? 0),
      mudancas,
      enviados,
      resta: fila.length > limite,
    };
  }

  /** Grava a resposta da nuvem. Devolve se algo mudou nas telas. */
  async aplicarNovidades(lote: Lote, n: Novidades): Promise<boolean> {
    return this.gravar(async ({ tx }) => {
      const config = tx.objectStore("config");
      const texto = await config.get(CONTA);
      // A conta foi trocada durante o envio: a resposta é de outra fazenda.
      if (!texto || (JSON.parse(texto) as Conta).fazendaId !== lote.fazendaId) return false;

      const g = new Gravacao(tx, false);
      const pendentes = tx.objectStore("pendentes");
      const recusas = new Map(n.recusados.map((r) => [`${r.tabela}/${r.id}`, r.motivo]));
      for (const p of lote.enviados) {
        if ((await pendentes.get(p.chave))?.marca !== p.marca) continue;
        const recusado = recusas.get(p.chave);
        if (recusado) await pendentes.put({ ...p, recusado });
        else await pendentes.delete(p.chave);
      }

      // Uma linha que mudou aqui durante o envio fica como está: ela vai no próximo.
      const naFila = new Set(await pendentes.getAllKeys());
      let mudou = false;
      for (const tabela of SINCRONIZADAS)
        for (const linha of n[tabela]) {
          if (naFila.has(`${tabela}/${linha.id}`)) continue;
          mudou = true;
          const animal = tabela === "animais" ? await tx.objectStore("animais").get(linha.id) : undefined;
          if (foiExcluido(linha)) {
            if (animal) await this.apagarAnimal(g, animal);
            else await g.apagar(tabela, linha.id);
          } else {
            if (animal?.fotoId && animal.fotoId !== (linha as Animal).fotoId)
              await g.apagar("fotos", animal.fotoId);
            await g.salvar(tabela, linha);
          }
        }
      if (!naFila.has("nomeFazenda/") && (await config.get("nomeFazenda")) !== n.nomeFazenda) {
        mudou = true;
        await config.put(n.nomeFazenda, "nomeFazenda");
      }
      await config.put(String(n.versao), VERSAO);
      return mudou;
    });
  }

  async filaDeFotos(): Promise<Pendente[]> {
    return (await (await this.db()).getAll("pendentes")).filter((p) => p.tabela === "fotos");
  }

  async tirarDaFila(item: Pendente) {
    await this.gravar(async ({ tx }) => {
      const pendentes = tx.objectStore("pendentes");
      if ((await pendentes.get(item.chave))?.marca === item.marca) await pendentes.delete(item.chave);
    });
  }

  async lerFoto(id: string) {
    return (await this.db()).get("fotos", id);
  }

  async fotosSemMiniatura(): Promise<string[]> {
    const tx = (await this.db()).transaction(["animais", "fotos"]);
    const faltam: string[] = [];
    for (const { fotoId } of await tx.objectStore("animais").getAll())
      if (fotoId && !(await tx.objectStore("fotos").get(fotoId))?.mini) faltam.push(fotoId);
    return faltam;
  }

  /** Guarda uma foto que veio da nuvem, se algum animal ainda a usa. */
  async guardarFoto(id: string, tamanho: TamanhoFoto, blob: Blob) {
    await this.gravar(async ({ tx }) => {
      const animais = await tx.objectStore("animais").getAll();
      if (!animais.some((a) => a.fotoId === id)) return;
      const atual = await tx.objectStore("fotos").get(id);
      await tx.objectStore("fotos").put({ ...atual, id, [tamanho]: blob });
    });
  }
}

interface Backup {
  estado: Estado;
  fotos: { id: string; grande: string; mini: string }[];
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const ehDia = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const ehPeso = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const lista = (v: unknown, valido: (i: Record<string, unknown>) => boolean) =>
  Array.isArray(v) && v.every((i) => ehObjeto(i) && typeof i.id === "string" && valido(i));

/** Confere o arquivo inteiro antes de apagar qualquer coisa. */
async function lerBackup(arquivo: Blob): Promise<Backup> {
  const invalido = new ErroDeRegra("Este arquivo não é uma cópia de segurança válida.");
  let b: unknown;
  try {
    b = JSON.parse(await arquivo.text());
  } catch {
    throw invalido;
  }
  if (!ehObjeto(b) || b.formato !== FORMATO_BACKUP || b.versao !== 1 || !ehObjeto(b.estado)) throw invalido;
  const e = b.estado;
  const ok =
    typeof e.nomeFazenda === "string" &&
    lista(
      e.animais,
      (a) => typeof a.numero === "string" && (CATEGORIAS as readonly unknown[]).includes(a.categoria)
    ) &&
    lista(e.pesagens, (p) => typeof p.animalId === "string" && ehDia(p.data) && ehPeso(p.pesoKg)) &&
    lista(
      e.movimentos,
      (m) =>
        typeof m.animalId === "string" &&
        ehDia(m.data) &&
        (m.pesoKg === undefined || ehPeso(m.pesoKg)) &&
        ((m.tipo === "entrada" && String(m.motivo) in MOTIVOS_ENTRADA) ||
          (m.tipo === "saida" && String(m.motivo) in MOTIVOS_SAIDA))
    ) &&
    lista(b.fotos, (f) => [f.grande, f.mini].every((u) => typeof u === "string" && u.startsWith("data:image/")));
  if (!ok) throw invalido;
  return b as unknown as Backup;
}

function paraDataUrl(blob: Blob): Promise<string> {
  return new Promise((ok, erro) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result as string);
    leitor.onerror = () => erro(leitor.error);
    leitor.readAsDataURL(blob);
  });
}

function deDataUrl(url: string): Blob {
  try {
    const bytes = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: "image/jpeg" });
  } catch {
    throw new ErroDeRegra("Uma das fotos da cópia de segurança está danificada.");
  }
}
