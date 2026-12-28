"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Botao } from "./Botao";

interface Props {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}

/** Janela que sobe do rodapé no celular e fica no centro no computador. */
export function Folha({ titulo, aoFechar, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialogo = ref.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="folha"
      aria-labelledby={id}
      onCancel={(e) => {
        // O seletor de arquivos também dispara "cancel", e ele sobe até aqui.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div className="p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id={id} className="text-xl font-bold">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-chao"
          >
            <X className="size-6" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

interface PropsConfirmar {
  titulo: string;
  texto: string;
  acao: string;
  tom?: React.ComponentProps<typeof Botao>["tom"];
  ocupado?: boolean;
  aoConfirmar: () => void;
  aoFechar: () => void;
}

export function Confirmar({ titulo, texto, acao, tom = "perigo", ocupado, aoConfirmar, aoFechar }: PropsConfirmar) {
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <p className="text-suave">{texto}</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <Botao tom="neutro" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao tom={tom} disabled={ocupado} onClick={aoConfirmar}>
          {acao}
        </Botao>
      </div>
    </Folha>
  );
}
