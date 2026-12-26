"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Brinco } from "@/components/Brinco";
import { Cabeca } from "@/components/Cabeca";
import { useDados, type AnimalCompleto } from "@/components/Dados";
import { Botao, classeBotao } from "@/components/Botao";
import { Foto } from "@/components/Foto";
import { Carregando, Pagina } from "@/components/Pagina";
import { formatarKg, normalizar, plural } from "@/lib/formato";
import { CATEGORIAS } from "@/lib/tipos";

const ORDENS = {
  numero: { texto: "Número", comparar: null },
  pesado: {
    texto: "Mais pesados",
    comparar: (a: AnimalCompleto, b: AnimalCompleto) => (b.pesoAtual ?? 0) - (a.pesoAtual ?? 0),
  },
  leve: {
    texto: "Mais leves",
    comparar: (a: AnimalCompleto, b: AnimalCompleto) => (a.pesoAtual ?? 0) - (b.pesoAtual ?? 0),
  },
  recente: {
    texto: "Últimas entradas",
    comparar: (a: AnimalCompleto, b: AnimalCompleto) =>
      (b.entrada?.data ?? "").localeCompare(a.entrada?.data ?? "") || b.criadoEm - a.criadoEm,
  },
};
type Ordem = keyof typeof ORDENS;

const POR_VEZ = 60;

export const combina = (a: AnimalCompleto, busca: string) =>
  [a.numero, a.lote, a.raca, a.categoria].some((c) => c && normalizar(c).includes(busca));

export function TelaRebanho() {
  const { situacao, animais, rebanho } = useDados();
  const [mostrarSaidas, setMostrarSaidas] = useState(false);
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("numero");
  const [limite, setLimite] = useState(POR_VEZ);
  const termo = normalizar(useDeferredValue(busca));

  const base = useMemo(
    () => (mostrarSaidas ? animais.filter((a) => a.saida) : rebanho),
    [mostrarSaidas, animais, rebanho]
  );
  const lista = useMemo(() => {
    const filtrada = base.filter((a) => (!categoria || a.categoria === categoria) && combina(a, termo));
    const { comparar } = ORDENS[ordem];
    return comparar ? filtrada.sort(comparar) : filtrada;
  }, [base, categoria, termo, ordem]);

  return (
    <Pagina
      titulo="Rebanho"
      acao={
        <Link href="/entrada" className={`${classeBotao("entrada")} max-lg:hidden`}>
          Registrar entrada
        </Link>
      }
    >
      <div className="grid gap-3 lg:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Número, lote ou raça"
            aria-label="Buscar animal"
            className="campo pl-11"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:contents">
          <select
            aria-label="Categoria"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="campo"
          >
            <option value="">Categorias</option>
            {CATEGORIAS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Ordenar por"
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as Ordem)}
            className="campo"
          >
            {Object.entries(ORDENS).map(([v, o]) => (
              <option key={v} value={v}>
                {o.texto}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="my-4 grid grid-cols-2 rounded-2xl bg-linha/70 p-1 sm:max-w-sm">
        {[false, true].map((saidas) => (
          <button
            key={String(saidas)}
            aria-pressed={mostrarSaidas === saidas}
            onClick={() => setMostrarSaidas(saidas)}
            className="min-h-11 rounded-xl font-semibold text-suave aria-pressed:bg-white aria-pressed:text-tinta"
          >
            {saidas ? "Já saíram" : "Na fazenda"} ({saidas ? animais.length - rebanho.length : rebanho.length})
          </button>
        ))}
      </div>

      {situacao === "carregando" ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <div className="py-14 text-center">
          <Cabeca className="mx-auto size-16 text-pasto/40" />
          <p className="mt-3 text-lg font-semibold">
            {base.length ? "Nenhum animal com esse filtro" : mostrarSaidas ? "Nenhuma saída ainda" : "Nenhum animal na fazenda"}
          </p>
        </div>
      ) : (
        <>
          {(termo || categoria) && <p className="mb-3 text-suave">{plural(lista.length, "animal", "animais")}</p>}
          <ul className="grid gap-3 md:grid-cols-2">
            {lista.slice(0, limite).map((a) => (
              <li key={a.id}>
                <Link href={`/animal?id=${a.id}`} className="cartao flex items-center gap-3 overflow-hidden pr-3 hover:shadow-md">
                  <Foto fotoId={a.fotoId} numero={a.numero} className="size-24" />
                  <span className="min-w-0 flex-1 py-2">
                    <Brinco numero={a.numero} />
                    <span className="mt-1 block truncate text-[0.9375rem] text-suave">
                      {[a.categoria, a.lote].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {a.pesoAtual !== undefined && (
                    <span className="shrink-0 text-lg font-bold">{formatarKg(a.pesoAtual)}</span>
                  )}
                  <ChevronRight className="size-5 shrink-0 text-suave" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {lista.length > limite && (
            <Botao tom="contorno" className="mt-4 w-full" onClick={() => setLimite(limite + POR_VEZ)}>
              Mostrar mais
            </Botao>
          )}
        </>
      )}
    </Pagina>
  );
}
