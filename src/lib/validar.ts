import { hoje, lerNumero } from "./formato";

export const PESO_MAXIMO = 2000;

/** Cada função devolve o texto do erro, ou undefined se estiver tudo certo. */
export function erroDoPeso(texto: string, obrigatorio = true) {
  if (!texto.trim()) return obrigatorio ? "Digite o peso" : undefined;
  const n = lerNumero(texto);
  if (n === null || n <= 0) return "Peso inválido";
  if (n > PESO_MAXIMO) return `Peso acima de ${PESO_MAXIMO} kg`;
}

export function erroDoValor(texto: string) {
  if (texto.trim() && lerNumero(texto) === null) return "Valor inválido";
}

export function erroDaData(dia: string) {
  if (!dia) return "Escolha a data";
  if (dia > hoje()) return "A data não pode ser no futuro";
}

/** Campo de texto opcional: vazio vira undefined. */
export const opcional = (texto: string) => texto.trim() || undefined;
export const numeroOpcional = (texto: string) => lerNumero(texto) ?? undefined;
