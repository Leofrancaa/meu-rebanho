import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaSaida } from "@/telas/Saida";

export const metadata: Metadata = { title: "Registrar saída" };

export default function PaginaSaida() {
  return (
    <Suspense>
      <TelaSaida />
    </Suspense>
  );
}
