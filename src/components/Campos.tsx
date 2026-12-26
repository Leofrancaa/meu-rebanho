"use client";

import { Camera, ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { prepararFoto } from "@/lib/foto";
import type { FotoPronta } from "@/lib/tipos";
import { useAviso } from "./Aviso";

interface PropsCampo extends Omit<React.ComponentProps<"input">, "onChange" | "value"> {
  rotulo: string;
  value: string;
  aoMudar: (v: string) => void;
  erro?: string;
  unidade?: string;
  opcoes?: string[];
}

export function Campo({ rotulo, erro, unidade, opcoes, aoMudar, className = "", ...input }: PropsCampo) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {rotulo}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`campo ${unidade ? "pr-12" : ""} ${className}`}
          aria-invalid={Boolean(erro)}
          aria-describedby={erro ? `${id}-erro` : undefined}
          list={opcoes?.length ? `${id}-opcoes` : undefined}
          autoComplete="off"
          onChange={(e) => aoMudar(e.target.value)}
          {...input}
        />
        {unidade && (
          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-suave">
            {unidade}
          </span>
        )}
      </div>
      {opcoes && opcoes.length > 0 && (
        <datalist id={`${id}-opcoes`}>
          {opcoes.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
      {erro && (
        <p id={`${id}-erro`} className="mt-1.5 text-[0.9375rem] font-medium text-perigo">
          {erro}
        </p>
      )}
    </div>
  );
}

interface PropsEscolha<T extends string> {
  rotulo: string;
  opcoes: readonly (readonly [T, string])[];
  value: T;
  aoMudar: (v: T) => void;
}

/** Opções em botões grandes, no lugar de uma lista suspensa. */
export function Escolha<T extends string>({ rotulo, opcoes, value, aoMudar }: PropsEscolha<T>) {
  const nome = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-semibold">{rotulo}</legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map(([v, texto]) => (
          <label
            key={v}
            className="flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] border-linha bg-white px-4 font-medium has-checked:border-mata has-checked:bg-mata has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-pasto"
          >
            <input
              type="radio"
              name={nome}
              className="sr-only"
              checked={v === value}
              onChange={() => aoMudar(v)}
            />
            {texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface PropsFoto {
  foto?: FotoPronta;
  /** Foto já salva, mostrada na edição. */
  atual?: React.ReactNode;
  aoMudar: (foto: FotoPronta | null) => void;
}

export function CampoFoto({ foto, atual, aoMudar }: PropsFoto) {
  const avisar = useAviso();
  const [lendo, setLendo] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const url = useMemo(() => foto && URL.createObjectURL(foto.grande), [foto]);

  async function ler(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    // Limpa para permitir escolher o mesmo arquivo de novo.
    e.target.value = "";
    if (!arquivo) return;
    setLendo(true);
    try {
      aoMudar(await prepararFoto(arquivo));
    } catch (erro) {
      avisar(erro instanceof Error ? erro.message : "Não consegui abrir esta imagem.", "erro");
    } finally {
      setLendo(false);
    }
  }

  const temFoto = Boolean(url || atual);
  const botao =
    "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl px-3 font-semibold transition";

  return (
    <div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={ler} />
      <input ref={galeria} type="file" accept="image/*" hidden onChange={ler} />
      <div className="cartao overflow-hidden">
        {temFoto || lendo ? (
          <div className="relative grid aspect-[4/3] place-items-center bg-broto">
            {lendo ? (
              <LoaderCircle className="size-9 animate-spin text-pasto" aria-label="Preparando a foto" />
            ) : url ? (
              // eslint-disable-next-line @next/next/no-img-element -- prévia local
              <img
                src={url}
                alt="Foto escolhida"
                className="absolute inset-0 size-full object-cover"
                onLoad={() => URL.revokeObjectURL(url)}
              />
            ) : (
              atual
            )}
            {!lendo && (
              <button
                type="button"
                onClick={() => aoMudar(null)}
                aria-label="Remover foto"
                className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-tinta/80 text-white"
              >
                <Trash2 className="size-5" aria-hidden />
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => camera.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-3 bg-broto py-9 text-pasto"
          >
            <span className="grid size-16 place-items-center rounded-full bg-pasto text-white">
              <Camera className="size-8" aria-hidden />
            </span>
            <span className="text-lg font-bold">Tirar foto do animal</span>
          </button>
        )}
        <div className="flex gap-2 p-2">
          {temFoto && (
            <button type="button" className={`${botao} hover:bg-chao`} onClick={() => camera.current?.click()}>
              <Camera className="size-5" aria-hidden /> Tirar outra
            </button>
          )}
          <button type="button" className={`${botao} hover:bg-chao`} onClick={() => galeria.current?.click()}>
            <ImagePlus className="size-5" aria-hidden /> {temFoto ? "Galeria" : "Escolher da galeria"}
          </button>
        </div>
      </div>
    </div>
  );
}
