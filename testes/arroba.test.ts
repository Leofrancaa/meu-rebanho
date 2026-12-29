import { expect, test } from "vitest";
import { valorPelaArroba } from "@/lib/formato";

test("valor por cabeça pela arroba usa 30 kg de peso vivo e arredonda nos centavos", () => {
  expect(valorPelaArroba(450, 320)).toBe(4800);
  expect(valorPelaArroba(412.5, 317.35)).toBe(4363.56);
});
