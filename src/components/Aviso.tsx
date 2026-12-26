"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { ErroDeRegra } from "@/lib/dados";

type Tipo = "ok" | "erro";
const Contexto = createContext<(texto: string, tipo?: Tipo) => void>(() => {});

export const useAviso = () => useContext(Contexto);

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof ErroDeRegra) return erro.message;
  console.error(erro);
  return "Algo deu errado e nada foi salvo. Tente de novo.";
}

export function AvisoProvider({ children }: { children: React.ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; tipo: Tipo; chave: number } | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);

  const avisar = useCallback((texto: string, tipo: Tipo = "ok") => {
    clearTimeout(relogio.current);
    setAviso({ texto, tipo, chave: Date.now() });
    relogio.current = setTimeout(() => setAviso(null), tipo === "erro" ? 6000 : 3500);
  }, []);

  return (
    <Contexto value={avisar}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+1rem)] z-50 flex justify-center"
      >
        {aviso && (
          <p
            key={aviso.chave}
            className={`surgir flex items-center gap-2.5 rounded-2xl px-4 py-3 font-semibold text-white shadow-lg ${
              aviso.tipo === "erro" ? "bg-perigo" : "bg-tinta"
            }`}
          >
            {aviso.tipo === "erro" ? (
              <CircleAlert className="size-5 shrink-0" aria-hidden />
            ) : (
              <CircleCheck className="size-5 shrink-0 text-brinco" aria-hidden />
            )}
            {aviso.texto}
          </p>
        )}
      </div>
    </Contexto>
  );
}
