import type { Metadata } from "next";
import { TelaRebanho } from "@/telas/Rebanho";

export const metadata: Metadata = { title: "Rebanho" };

export default function PaginaRebanho() {
  return <TelaRebanho />;
}
