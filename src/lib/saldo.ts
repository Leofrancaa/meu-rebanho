import type { Movimento } from "./tipos";

/** Movimentos em que se espera dinheiro; nos outros, a falta do valor é normal. */
const COM_DINHEIRO = new Set<Movimento["motivo"]>(["compra", "venda", "abate"]);

/** Soma em centavos, para não acumular erro de arredondamento. */
const somar = (ms: Movimento[]) => ms.reduce((s, m) => s + Math.round((m.valor ?? 0) * 100), 0);

/** Saldo em reais: o que foi recebido nas saídas menos o que foi pago nas entradas. */
export function calcularSaldo(movimentos: Movimento[]) {
  const recebido = somar(movimentos.filter((m) => m.tipo === "saida"));
  const pago = somar(movimentos.filter((m) => m.tipo === "entrada"));
  return {
    recebido: recebido / 100,
    pago: pago / 100,
    saldo: (recebido - pago) / 100,
    semValor: movimentos.filter((m) => m.valor === undefined && COM_DINHEIRO.has(m.motivo)).length,
  };
}
