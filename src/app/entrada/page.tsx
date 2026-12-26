import type { Metadata } from "next";
import { TelaEntrada } from "@/telas/Entrada";

export const metadata: Metadata = { title: "Registrar entrada" };

export default function PaginaEntrada() {
  return <TelaEntrada />;
}
