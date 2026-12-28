"use client";

import { Sheet } from "lucide-react";
import { useMemo, useState } from "react";
import { useDados, type MovimentoComAnimal } from "@/components/Dados";
import { Botao } from "@/components/Botao";
import { ItemMovimento } from "@/components/ItemMovimento";
import { Carregando, Pagina } from "@/components/Pagina";
import { baixarPlanilha } from "@/lib/arquivo";
import { deDia, formatarReais, plural } from "@/lib/formato";
import { calcularSaldo } from "@/lib/saldo";

const FILTROS = [
  ["", "Tudo"],
  ["entrada", "Entradas"],
  ["saida", "Saídas"],
] as const;
const POR_VEZ = 100;

export function TelaHistorico() {
  const { situacao, movimentos } = useDados();
  const [tipo, setTipo] = useState<(typeof FILTROS)[number][0]>("");
  const [limite, setLimite] = useState(POR_VEZ);

  const lista = useMemo(() => (tipo ? movimentos.filter((m) => m.tipo === tipo) : movimentos), [movimentos, tipo]);
  const meses = useMemo(() => {
    const grupos = new Map<string, MovimentoComAnimal[]>();
    for (const m of lista.slice(0, limite)) {
      const mes = m.data.slice(0, 7);
      grupos.set(mes, [...(grupos.get(mes) ?? []), m]);
    }
    return [...grupos];
  }, [lista, limite]);

  return (
    <Pagina
      titulo="Histórico"
      estreita
      acao={
        lista.length > 0 && (
          <Botao tom="contorno" className="min-h-11! px-4! text-base!" onClick={() => baixarPlanilha(lista)}>
            <Sheet className="size-5" aria-hidden /> Planilha
          </Botao>
        )
      }
    >
      <div className="mb-5 grid grid-cols-3 rounded-2xl bg-linha/70 p-1">
        {FILTROS.map(([v, texto]) => (
          <button
            key={v}
            aria-pressed={tipo === v}
            onClick={() => setTipo(v)}
            className="min-h-11 rounded-xl font-semibold text-suave aria-pressed:bg-white aria-pressed:text-tinta"
          >
            {texto}
          </button>
        ))}
      </div>

      {situacao === "carregando" ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <p className="py-14 text-center text-lg font-semibold">Nenhum registro ainda</p>
      ) : (
        <div className="grid gap-6">
          {meses.map(([mes, itens]) => {
            // Os totais usam o mês inteiro, mesmo que a lista ainda não mostre tudo.
            const doMes = lista.filter((m) => m.data.startsWith(mes));
            const entradas = doMes.filter((m) => m.tipo === "entrada");
            const saidas = doMes.filter((m) => m.tipo === "saida");
            const resumo = [
              entradas.length > 0 && plural(entradas.length, "entrada", "entradas"),
              saidas.length > 0 && plural(saidas.length, "saída", "saídas"),
            ];
            const { recebido, pago, saldo } = calcularSaldo(doMes);
            return (
              <section key={mes}>
                <h2 className="text-lg font-bold first-letter:uppercase">
                  {deDia(`${mes}-01`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                </h2>
                <p className="mb-2 text-[0.9375rem] text-suave">
                  {[
                    ...resumo,
                    pago > 0 && `pago ${formatarReais(pago)}`,
                    recebido > 0 && `recebido ${formatarReais(recebido)}`,
                    pago > 0 && recebido > 0 && `saldo ${formatarReais(saldo)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <ul className="cartao divide-y divide-linha overflow-hidden">
                  {itens.map((m) => (
                    <li key={m.id}>
                      <ItemMovimento movimento={m} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {lista.length > limite && (
            <Botao tom="contorno" onClick={() => setLimite(limite + POR_VEZ)}>
              Mostrar mais
            </Botao>
          )}
        </div>
      )}
    </Pagina>
  );
}
