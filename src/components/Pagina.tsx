"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

interface Props {
  titulo: string;
  voltar?: string;
  estreita?: boolean;
  acao?: React.ReactNode;
  children: React.ReactNode;
}

export function Pagina({ titulo, voltar, estreita, acao, children }: Props) {
  const router = useRouter();
  return (
    <div className={`mx-auto px-4 sm:px-6 lg:px-8 ${estreita ? "max-w-2xl" : "max-w-6xl"}`}>
      <header className="flex min-h-18 items-center gap-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 lg:pt-8 lg:pb-5">
        {voltar && (
          <button
            onClick={() => (window.history.length > 1 ? router.back() : router.replace(voltar))}
            aria-label="Voltar"
            className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-linha"
          >
            <ArrowLeft className="size-6" aria-hidden />
          </button>
        )}
        <h1 className="mr-auto min-w-0 text-[1.75rem] leading-tight font-bold">{titulo}</h1>
        {acao}
      </header>
      {children}
    </div>
  );
}

export function Carregando() {
  return (
    <div role="status" aria-label="Carregando" className="grid gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="cartao h-20 animate-pulse" />
      ))}
    </div>
  );
}
