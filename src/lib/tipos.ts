export const CATEGORIAS = ["Boi", "Vaca", "Touro", "Novilho", "Novilha", "Bezerro", "Bezerra"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const MOTIVOS_ENTRADA = {
  compra: "Compra",
  nascimento: "Nascimento",
  transferencia: "Transferência",
  inicial: "Já estava na fazenda",
} as const;
export type MotivoEntrada = keyof typeof MOTIVOS_ENTRADA;

export const MOTIVOS_SAIDA = {
  venda: "Venda",
  abate: "Abate",
  morte: "Morte",
  transferencia: "Transferência",
  extravio: "Roubo ou extravio",
} as const;
export type MotivoSaida = keyof typeof MOTIVOS_SAIDA;

/** Datas de calendário são sempre texto "AAAA-MM-DD", sem fuso horário. */
export type Dia = string;

export interface Animal {
  id: string;
  /** Número do brinco. É texto para preservar zeros à esquerda ("0042"). */
  numero: string;
  categoria: Categoria;
  raca?: string;
  lote?: string;
  observacao?: string;
  fotoId?: string;
  criadoEm: number;
  /** Marca os dados de demonstração, para poderem ser apagados de uma vez. */
  exemplo?: boolean;
}

export interface Pesagem {
  id: string;
  animalId: string;
  data: Dia;
  pesoKg: number;
  criadoEm: number;
  /** Preenchido quando a pesagem veio de uma entrada ou saída. */
  movimentoId?: string;
}

interface MovimentoBase {
  id: string;
  animalId: string;
  data: Dia;
  pesoKg?: number;
  /** Valor em reais, por cabeça. */
  valor?: number;
  /** Preço da arroba negociado, em reais. */
  valorArroba?: number;
  observacao?: string;
  criadoEm: number;
}
export type Entrada = MovimentoBase & { tipo: "entrada"; motivo: MotivoEntrada };
export type Saida = MovimentoBase & { tipo: "saida"; motivo: MotivoSaida };
export type Movimento = Entrada | Saida;

export interface Estado {
  nomeFazenda: string;
  animais: Animal[];
  pesagens: Pesagem[];
  movimentos: Movimento[];
}

export type DadosAnimal = Pick<Animal, "numero" | "categoria" | "raca" | "lote" | "observacao">;

export interface NovaEntrada extends DadosAnimal {
  motivo: MotivoEntrada;
  data: Dia;
  pesoKg: number;
  valor?: number;
  valorArroba?: number;
  foto?: FotoPronta;
}

export interface NovaSaida {
  /** `pesoKg` só vem preenchido se o animal foi pesado na saída. */
  animais: { id: string; pesoKg?: number; valor?: number }[];
  motivo: MotivoSaida;
  data: Dia;
  valorArroba?: number;
  observacao?: string;
}

export interface FotoPronta {
  grande: Blob;
  mini: Blob;
}
export type TamanhoFoto = keyof FotoPronta;
