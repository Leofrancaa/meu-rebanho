import type { TamanhoFoto } from "../tipos";
import type { RepositorioIndexedDB, Conta } from "./indexeddb";
import { ErroDeConexao, ErroDeSessao, type Nuvem } from "./nuvem";

const LINHAS_POR_ENVIO = 300;
const FOTOS_POR_VEZ = 20;

export interface EstadoNuvem {
  /** undefined: ainda não leu o aparelho. null: ninguém entrou neste aparelho. */
  conta: Conta | null | undefined;
  situacao: "parado" | "enviando" | "semInternet" | "semSessao" | "erro";
  /** Registros e fotos que ainda não chegaram à nuvem. */
  pendentes: number;
  /** Registros que a nuvem não aceitou. Continuam no aparelho. */
  recusados: number;
}

const INICIAL: EstadoNuvem = { conta: undefined, situacao: "parado", pendentes: 0, recusados: 0 };

/**
 * Mantém o aparelho e a nuvem iguais. As telas sempre leem e gravam no aparelho;
 * daqui sai o que está na fila e entra o que os outros aparelhos registraram.
 */
export class Sincronizador {
  estado = INICIAL;
  /** Chamado quando chegam dados novos, para as telas recarregarem. */
  aoReceber?: () => void;
  private ouvintes = new Set<() => void>();
  private emCurso?: Promise<void>;
  private repetir = false;
  /** Fotos que a nuvem disse não ter, para não pedir de novo a cada minuto. */
  private semFoto = new Set<string>();

  constructor(
    private local: RepositorioIndexedDB,
    private nuvem: Nuvem
  ) {
    local.buscarFoto = (id, tamanho) => this.buscarFoto(id, tamanho);
  }

  assinar = (f: () => void) => {
    this.ouvintes.add(f);
    return () => void this.ouvintes.delete(f);
  };

  private async mudar(situacao: EstadoNuvem["situacao"]) {
    const [conta, fila] = await Promise.all([this.local.conta(), this.local.contarFila()]);
    this.estado = { conta, situacao, ...fila };
    this.ouvintes.forEach((f) => f());
  }

  /** Lê a conta guardada no aparelho, sem esperar a internet nem as outras abas. */
  async abrir() {
    if (this.estado.conta === undefined) await this.mudar("parado");
  }

  /** Pode ser chamado à vontade: chamadas durante um envio viram uma só, logo depois. */
  sincronizar(): Promise<void> {
    if (this.emCurso) {
      this.repetir = true;
      return this.emCurso;
    }
    this.emCurso = (async () => {
      do {
        this.repetir = false;
        await this.comTrava(() => this.rodada());
      } while (this.repetir);
    })().finally(() => {
      this.emCurso = undefined;
    });
    return this.emCurso;
  }

  /** Duas abas abertas não sincronizam ao mesmo tempo. */
  private async comTrava(acao: () => Promise<void>): Promise<void> {
    await (typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request("meu-rebanho-nuvem", async () => acao())
      : acao());
  }

  private async rodada() {
    try {
      const conta = await this.local.conta();
      if (!conta) return await this.mudar("parado");
      if (conta.encerrada) return await this.mudar("semSessao");
      await this.mudar("enviando");
      await this.trocarLinhas();
      await this.enviarFotos();
      await this.baixarMiniaturas();
      await this.mudar("parado");
    } catch (erro) {
      if (erro instanceof ErroDeSessao) return this.mudar("semSessao");
      if (erro instanceof ErroDeConexao) return this.mudar("semInternet");
      console.error("Falha ao sincronizar", erro);
      await this.mudar("erro");
    }
  }

  private async trocarLinhas() {
    let resta: boolean;
    do {
      const lote = await this.local.lerFila(LINHAS_POR_ENVIO);
      if (!lote) return;
      const novidades = await this.nuvem.sincronizar(lote.fazendaId, lote.versao, lote.mudancas);
      if (await this.local.aplicarNovidades(lote, novidades)) this.aoReceber?.();
      resta = lote.resta;
    } while (resta);
  }

  private async enviarFotos() {
    for (const item of await this.local.filaDeFotos()) {
      if (item.excluido) await this.nuvem.apagarFoto(item.id);
      else {
        const foto = await this.local.lerFoto(item.id);
        if (foto) await this.nuvem.enviarFoto(item.id, foto);
      }
      await this.local.tirarDaFila(item);
      await this.mudar("enviando");
    }
  }

  /** Deixa as miniaturas no aparelho para o rebanho aparecer com foto no pasto. */
  private async baixarMiniaturas() {
    const faltam = (await this.local.fotosSemMiniatura()).filter((id) => !this.semFoto.has(id));
    for (let i = 0; i < faltam.length; i += FOTOS_POR_VEZ) {
      const ids = faltam.slice(i, i + FOTOS_POR_VEZ);
      const blobs = await this.nuvem.baixarFotos(ids, "mini");
      for (const [j, blob] of blobs.entries()) {
        if (blob) await this.local.guardarFoto(ids[j], "mini", blob);
        else this.semFoto.add(ids[j]);
      }
    }
  }

  private async buscarFoto(id: string, tamanho: TamanhoFoto): Promise<Blob | null> {
    try {
      if (!(await this.local.conta())) return null;
      const [blob] = await this.nuvem.baixarFotos([id], tamanho);
      if (blob) await this.local.guardarFoto(id, tamanho, blob);
      return blob;
    } catch {
      return null;
    }
  }
}
