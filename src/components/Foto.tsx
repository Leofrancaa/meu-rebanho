"use client";

import { useEffect, useState } from "react";
import { repositorio } from "@/lib/dados";
import type { TamanhoFoto } from "@/lib/tipos";
import { Cabeca } from "./Cabeca";

interface Props {
  fotoId?: string;
  numero: string;
  tamanho?: TamanhoFoto;
  className?: string;
}

export function Foto({ fotoId, numero, tamanho = "mini", className = "" }: Props) {
  const [foto, setFoto] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    if (!fotoId) return;
    let vale = true;
    repositorio
      .urlDaFoto(fotoId, tamanho)
      .then((url) => vale && url && setFoto({ id: fotoId, url }))
      .catch(console.error);
    return () => {
      vale = false;
    };
  }, [fotoId, tamanho]);

  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden bg-broto text-pasto/45 ${className}`}>
      {foto && foto.id === fotoId ? (
        // eslint-disable-next-line @next/next/no-img-element -- a foto vem do aparelho, não de um servidor
        <img src={foto.url} alt={`Foto do animal ${numero}`} className="size-full object-cover" />
      ) : (
        <Cabeca className="w-3/5 max-w-28" />
      )}
    </span>
  );
}
