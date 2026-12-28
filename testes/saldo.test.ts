import { expect, test } from "vitest";
import { calcularSaldo } from "@/lib/saldo";
import type { Movimento } from "@/lib/tipos";

const base = { id: "m", animalId: "a", data: "2026-12-01", criadoEm: 0 };
const entrada = (valor?: number, motivo: "compra" | "nascimento" = "compra"): Movimento => ({ ...base, tipo: "entrada", motivo, valor });
const saida = (valor?: number, motivo: "venda" | "morte" = "venda"): Movimento => ({ ...base, tipo: "saida", motivo, valor });

test("saldo é o recebido nas saídas menos o pago nas entradas", () => {
  expect(calcularSaldo([entrada(3000), entrada(2500.5), saida(4650)])).toEqual({
    recebido: 4650,
    pago: 5500.5,
    saldo: -850.5,
    semValor: 0,
  });
});

test("centavos não acumulam erro", () => {
  expect(calcularSaldo([saida(0.1), saida(0.2), entrada(0.3)]).saldo).toBe(0);
});

test("só compra e venda sem valor são avisadas", () => {
  expect(calcularSaldo([entrada(), saida(), entrada(undefined, "nascimento"), saida(undefined, "morte")]).semValor).toBe(2);
});
