import type { Dia } from "./tipos";

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const decimal2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatarNumero = (n: number) => numero.format(n);
export const formatarKg = (n: number) => `${numero.format(n)} kg`;
/** Duas casas, sem o R$: "4.363,56". */
export const formatarCentavos = (n: number) => decimal2.format(n);
export const formatarReais = (n: number) => reais.format(n);
export const formatarGanho = (n: number) => `${n > 0 ? "+" : ""}${decimal2.format(n)} kg/dia`;

/** 1 arroba = 15 kg de carcaça. Com 50% de rendimento, são 30 kg de peso vivo. */
export const KG_VIVO_POR_ARROBA = 30;
export const formatarArrobas = (kg: number) => `${numero.format(kg / KG_VIVO_POR_ARROBA)} @`;
export const formatarValorArroba = (n: number) => `${formatarReais(n)}/@`;

/** Valor por cabeça, em reais e arredondado nos centavos. */
export const valorPelaArroba = (kg: number, valorArroba: number) =>
  Math.round((kg / KG_VIVO_POR_ARROBA) * valorArroba * 100) / 100;

export const plural = (n: number, um: string, varios: string) => `${numero.format(n)} ${n === 1 ? um : varios}`;

/**
 * Lê números digitados no padrão brasileiro: "412,5", "1.250", "1.250,50".
 * Também aceita ponto como decimal ("412.5"). Devolve null se não for número.
 */
export function lerNumero(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const limpo =
    t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replaceAll(".", "").replace(",", ".") : t;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

export function paraDia(d: Date): Dia {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const hoje = () => paraDia(new Date());

export function deDia(dia: Dia): Date {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export const diasEntre = (de: Dia, ate: Dia) =>
  Math.round((deDia(ate).getTime() - deDia(de).getTime()) / 86_400_000);

export const formatarData = (dia: Dia) =>
  deDia(dia).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

export function formatarDataCurta(dia: Dia) {
  const dias = diasEntre(dia, hoje());
  if (dias === 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return formatarData(dia);
}

export const nomeDoMes = (d: Date) => d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
