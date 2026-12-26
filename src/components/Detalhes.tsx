"use client";

import { useMemo } from "react";
import { CATEGORIAS, type Categoria, type DadosAnimal } from "@/lib/tipos";
import { opcional } from "@/lib/validar";
import { Campo, Escolha } from "./Campos";
import { useDados } from "./Dados";

export interface Detalhes {
  categoria: Categoria;
  raca: string;
  lote: string;
  observacao: string;
}

const OPCOES = CATEGORIAS.map((c) => [c, c] as const);

export const detalhesParaDados = (d: Detalhes): Omit<DadosAnimal, "numero"> => ({
  categoria: d.categoria,
  raca: opcional(d.raca),
  lote: opcional(d.lote),
  observacao: opcional(d.observacao),
});

/** Campos que se repetem no cadastro e na edição. */
export function CamposDetalhes({ valor, aoMudar }: { valor: Detalhes; aoMudar: (d: Detalhes) => void }) {
  const { animais } = useDados();
  const [racas, lotes] = useMemo(
    () => [
      [...new Set(animais.flatMap((a) => a.raca ?? []))].sort(),
      [...new Set(animais.flatMap((a) => a.lote ?? []))].sort(),
    ],
    [animais]
  );
  const mudar = (parte: Partial<Detalhes>) => aoMudar({ ...valor, ...parte });

  return (
    <>
      <Escolha rotulo="Categoria" opcoes={OPCOES} value={valor.categoria} aoMudar={(categoria) => mudar({ categoria })} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Raça" value={valor.raca} opcoes={racas} aoMudar={(raca) => mudar({ raca })} />
        <Campo rotulo="Lote ou pasto" value={valor.lote} opcoes={lotes} aoMudar={(lote) => mudar({ lote })} />
      </div>
      <Campo rotulo="Observação" value={valor.observacao} aoMudar={(observacao) => mudar({ observacao })} />
    </>
  );
}
