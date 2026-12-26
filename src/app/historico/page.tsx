import type { Metadata } from "next";
import { TelaHistorico } from "@/telas/Historico";

export const metadata: Metadata = { title: "Histórico" };

export default function PaginaHistorico() {
  return <TelaHistorico />;
}
