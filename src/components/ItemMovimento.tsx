import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import Link from "next/link";
import { formatarDataCurta, formatarKg, formatarReais, formatarValorArroba } from "@/lib/formato";
import { MOTIVOS_ENTRADA, MOTIVOS_SAIDA, type Movimento } from "@/lib/tipos";
import { Brinco } from "./Brinco";
import type { MovimentoComAnimal } from "./Dados";

export const nomeDoMotivo = (m: Movimento) =>
  m.tipo === "entrada" ? MOTIVOS_ENTRADA[m.motivo] : MOTIVOS_SAIDA[m.motivo];

/** "R$ 4.800,00 · R$ 320,00/@", com o que tiver sido informado. */
export const textoDoValor = (m: Movimento) =>
  [
    m.valor !== undefined && formatarReais(m.valor),
    m.valorArroba !== undefined && formatarValorArroba(m.valorArroba),
  ]
    .filter(Boolean)
    .join(" · ");

export function ItemMovimento({ movimento: m }: { movimento: MovimentoComAnimal }) {
  const entrada = m.tipo === "entrada";
  const Icone = entrada ? ArrowDownToLine : ArrowUpFromLine;
  return (
    <Link href={`/animal?id=${m.animalId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-chao/60">
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-full ${entrada ? "bg-broto text-pasto" : "bg-palha text-[#8a4408]"}`}
      >
        <Icone className="size-5" aria-label={entrada ? "Entrada" : "Saída"} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{nomeDoMotivo(m)}</span>
        <span className="block text-[0.9375rem] text-suave">
          {[formatarDataCurta(m.data), m.pesoKg !== undefined && formatarKg(m.pesoKg)].filter(Boolean).join(" · ")}
        </span>
        {(m.valor !== undefined || m.valorArroba !== undefined) && (
          <span className="block text-[0.9375rem] text-suave">{textoDoValor(m)}</span>
        )}
      </span>
      <Brinco numero={m.animal.numero} />
    </Link>
  );
}
