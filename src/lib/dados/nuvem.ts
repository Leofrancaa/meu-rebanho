import type { Animal, FotoPronta, Movimento, Pesagem, TamanhoFoto } from "../tipos";
import { ErroDeRegra } from "./repositorio";

/**
 * Conversa com o Neon: login, banco (só pelas funções de banco/esquema.sql) e fotos.
 *
 * Os endereços são do próprio site e o netlify.toml repassa para o Neon. Assim o
 * cookie do login é do nosso domínio; o Safari do iPhone bloqueia o de outros.
 */
const AUTH = "/api/auth";
const BANCO = "/api/banco/rpc";
const FOTOS = "/api/fotos";

export interface Fazenda {
  id: string;
  nome: string;
  codigoConvite: string;
}

export type Excluido = { id: string; excluido: true };
type Linhas<A> = {
  animais: (A | Excluido)[];
  movimentos: (Movimento | Excluido)[];
  pesagens: (Pesagem | Excluido)[];
};
export type Mudancas = Linhas<Animal & { atualizadoEm: number }> & { nomeFazenda?: { nome: string; em: number } };
export type Novidades = Linhas<Animal> & {
  versao: number;
  nomeFazenda: string;
  recusados: { tabela: string; id: string; motivo: string }[];
};

type PedidoFoto = { id: string; tamanho: TamanhoFoto; bytes?: number };

/** O que o app precisa da nuvem. Os testes usam outra implementação. */
export interface Nuvem {
  sincronizar(fazendaId: string, desde: number, mudancas: Mudancas): Promise<Novidades>;
  enviarFoto(id: string, foto: Partial<FotoPronta>): Promise<void>;
  /** Devolve null no lugar das fotos que ainda não chegaram à nuvem. */
  baixarFotos(ids: string[], tamanho: TamanhoFoto): Promise<(Blob | null)[]>;
  apagarFoto(id: string): Promise<void>;
}

/** O login venceu ou foi encerrado; os dados do aparelho continuam lá. */
export class ErroDeSessao extends ErroDeRegra {
  constructor() {
    super("Entre na sua conta de novo.");
  }
}
export class ErroDeConexao extends ErroDeRegra {
  constructor() {
    super("Não consegui falar com a nuvem. Confira a internet e tente de novo.");
  }
}

const MENSAGENS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha errados.",
  USER_ALREADY_EXISTS: "Já existe uma conta com este e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com este e-mail.",
  INVALID_EMAIL: "Este e-mail não parece certo.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha é longa demais.",
  INVALID_TOKEN: "Este link já foi usado ou venceu. Peça outro.",
};

async function pedir(url: string, init: RequestInit): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new ErroDeConexao();
  }
  if (r.status >= 500) throw new ErroDeConexao();
  return r;
}

const postar = (url: string, corpo: unknown, cabecalhos: Record<string, string> = {}) =>
  pedir(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...cabecalhos },
    body: JSON.stringify(corpo),
  });

async function autenticar(caminho: string, corpo: unknown) {
  const r = await postar(`${AUTH}/${caminho}`, corpo);
  if (r.ok) return;
  if (r.status === 429) throw new ErroDeRegra("Muitas tentativas. Espere um minuto e tente de novo.");
  const { code } = await r.json().catch(() => ({ code: "" }));
  throw new ErroDeRegra(MENSAGENS[code] ?? "Não foi possível concluir. Tente de novo.");
}

export class NuvemNeon implements Nuvem {
  /** Passe de 15 minutos que o banco e as fotos aceitam. */
  private passe?: { valor: string; venceEm: number };

  async entrar(email: string, senha: string) {
    this.passe = undefined;
    await autenticar("sign-in/email", { email, password: senha });
  }

  async criarConta(nome: string, email: string, senha: string) {
    this.passe = undefined;
    await autenticar("sign-up/email", { name: nome, email, password: senha });
  }

  async sair() {
    this.passe = undefined;
    await autenticar("sign-out", {});
  }

  /** Manda um e-mail com link que volta para `endereco` com ?token=. */
  pedirNovaSenha(email: string, endereco: string) {
    return autenticar("request-password-reset", { email, redirectTo: endereco });
  }

  trocarSenha(token: string, senha: string) {
    return autenticar("reset-password", { token, newPassword: senha });
  }

  private async obterPasse() {
    if (this.passe && this.passe.venceEm > Date.now()) return this.passe.valor;
    const r = await pedir(`${AUTH}/token`, { cache: "no-store" });
    if (r.status === 401) throw new ErroDeSessao();
    const corpo = await r.json().catch(() => null);
    if (!r.ok || typeof corpo?.token !== "string") throw new ErroDeConexao();
    // Vale 15 minutos; troca antes para não vencer no meio de um envio. Conta pelo
    // tempo decorrido porque o relógio do celular pode estar errado.
    this.passe = { valor: corpo.token, venceEm: Date.now() + 10 * 60_000 };
    return this.passe.valor;
  }

  private async comPasse(url: string, corpo: unknown) {
    let r = await postar(url, corpo, { authorization: `Bearer ${await this.obterPasse()}` });
    if (r.status === 401) {
      this.passe = undefined;
      r = await postar(url, corpo, { authorization: `Bearer ${await this.obterPasse()}` });
      if (r.status === 401) throw new ErroDeSessao();
    }
    return r;
  }

  private async chamar<T>(funcao: string, args: object): Promise<T> {
    const r = await this.comPasse(`${BANCO}/${funcao}`, args);
    const corpo = await r.json().catch(() => null);
    if (r.ok) return corpo as T;
    // P0001 e 42501 trazem mensagens escritas para o usuário em banco/esquema.sql.
    if (corpo?.code === "P0001" || corpo?.code === "42501") throw new ErroDeRegra(corpo.message);
    throw new Error(`Falha em ${funcao}: ${r.status} ${corpo?.message ?? ""}`);
  }

  minhaFazenda() {
    return this.chamar<Fazenda | null>("minha_fazenda", {});
  }
  criarFazenda(nome: string) {
    return this.chamar<Fazenda>("criar_fazenda", { p_nome: nome });
  }
  entrarNaFazenda(codigo: string) {
    return this.chamar<Fazenda>("entrar_na_fazenda", { p_codigo: codigo });
  }

  sincronizar(fazendaId: string, desde: number, mudancas: Mudancas) {
    return this.chamar<Novidades>("sincronizar", { p_fazenda: fazendaId, p_desde: desde, p_mudancas: mudancas });
  }

  private async enderecos(operacao: "enviar" | "baixar" | "apagar", itens: PedidoFoto[]): Promise<string[]> {
    const r = await this.comPasse(FOTOS, { operacao, itens });
    if (!r.ok) throw new Error(`Falha nas fotos: ${r.status}`);
    return (await r.json()).urls;
  }

  async enviarFoto(id: string, foto: Partial<FotoPronta>) {
    const partes = (["mini", "grande"] as const).flatMap((tamanho) => {
      const blob = foto[tamanho];
      return blob ? [{ tamanho, blob }] : [];
    });
    const urls = await this.enderecos(
      "enviar",
      partes.map(({ tamanho, blob }) => ({ id, tamanho, bytes: blob.size }))
    );
    for (const [i, url] of urls.entries()) {
      const r = await pedir(url, { method: "PUT", body: partes[i].blob });
      if (!r.ok) throw new Error(`Falha ao enviar foto: ${r.status}`);
    }
  }

  async baixarFotos(ids: string[], tamanho: TamanhoFoto) {
    const urls = await this.enderecos(
      "baixar",
      ids.map((id) => ({ id, tamanho }))
    );
    return Promise.all(
      urls.map(async (url) => {
        const r = await pedir(url, {});
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`Falha ao baixar foto: ${r.status}`);
        return new Blob([await r.arrayBuffer()], { type: "image/jpeg" });
      })
    );
  }

  async apagarFoto(id: string) {
    const urls = await this.enderecos("apagar", [
      { id, tamanho: "mini" },
      { id, tamanho: "grande" },
    ]);
    for (const url of urls) {
      const r = await pedir(url, { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new Error(`Falha ao apagar foto: ${r.status}`);
    }
  }
}
