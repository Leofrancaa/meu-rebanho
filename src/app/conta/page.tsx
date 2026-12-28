import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaConta } from "@/telas/Conta";

export const metadata: Metadata = { title: "Conta" };

export default function PaginaConta() {
  return (
    <Suspense>
      <TelaConta />
    </Suspense>
  );
}
