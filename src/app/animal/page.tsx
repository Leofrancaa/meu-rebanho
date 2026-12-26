import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaAnimal } from "@/telas/Animal";

export const metadata: Metadata = { title: "Animal" };

export default function PaginaAnimal() {
  return (
    <Suspense>
      <TelaAnimal />
    </Suspense>
  );
}
