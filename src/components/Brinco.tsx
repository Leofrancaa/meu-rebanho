const TAMANHOS = {
  p: "h-9 min-w-14 rounded-lg px-2 pt-1.5 text-xl",
  g: "h-20 min-w-28 rounded-2xl px-4 pt-4 text-5xl",
};

/** Número do animal desenhado como um brinco de orelha. */
export function Brinco({ numero, tamanho = "p" }: { numero: string; tamanho?: keyof typeof TAMANHOS }) {
  return (
    <span
      className={`relative inline-flex max-w-full shrink-0 items-center justify-center bg-brinco font-brinco leading-none font-bold text-tinta tabular-nums ${TAMANHOS[tamanho]}`}
    >
      <span
        aria-hidden
        className={`absolute left-1/2 -translate-x-1/2 rounded-full bg-tinta/75 ${tamanho === "p" ? "top-1 size-1.5" : "top-2 size-2.5"}`}
      />
      <span className="truncate">{numero}</span>
    </span>
  );
}
