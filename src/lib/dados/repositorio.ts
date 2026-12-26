import type { Dia, DadosAnimal, Estado, FotoPronta, NovaEntrada, NovaSaida, TamanhoFoto } from "../tipos";

/**
 * Contrato entre as telas e o lugar onde os dados ficam guardados.
 *
 * As telas só conhecem esta interface. Para ligar um banco de dados, crie outra
 * implementação (por exemplo `supabase.ts`) e troque-a em `dados/index.ts`.
 * Erros com mensagem para o usuário devem ser lançados como `ErroDeRegra`.
 */
export interface Repositorio {
  carregar(): Promise<Estado>;
  salvarNomeFazenda(nome: string): Promise<void>;

  /** Cria o animal, a entrada e a primeira pesagem. Devolve o id do animal. */
  registrarEntrada(entrada: NovaEntrada): Promise<string>;
  /** Registra a saída de um ou mais animais: ou todos saem, ou nenhum. */
  registrarSaida(saida: NovaSaida): Promise<void>;
  /** Apaga uma saída registrada por engano; o animal volta ao rebanho. */
  desfazerSaida(movimentoId: string): Promise<void>;

  registrarPesagem(pesagem: { animalId: string; data: Dia; pesoKg: number }): Promise<void>;
  excluirPesagem(id: string): Promise<void>;

  /** `foto`: undefined mantém a atual, null remove. */
  atualizarAnimal(id: string, dados: DadosAnimal, foto?: FotoPronta | null): Promise<void>;
  /** Apaga o animal com fotos, pesagens e movimentos. */
  excluirAnimal(id: string): Promise<void>;

  /** Endereço para usar em <img src>. */
  urlDaFoto(fotoId: string, tamanho: TamanhoFoto): Promise<string | null>;

  exportarBackup(): Promise<Blob>;
  /** Substitui todos os dados pelos do arquivo. */
  importarBackup(arquivo: Blob): Promise<void>;

  /**
   * Chamado ao abrir o app. Na primeira vez, com o rebanho vazio, inclui os
   * exemplos. Com um banco de dados real, pode não fazer nada.
   */
  prepararPrimeiroUso(): Promise<void>;
  incluirExemplos(): Promise<void>;
  removerExemplos(): Promise<void>;
}

export class ErroDeRegra extends Error {}
