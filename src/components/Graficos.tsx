"use client";

import { deDia, formatarData, formatarKg, nomeDoMes } from "@/lib/formato";
import type { Movimento, Pesagem } from "@/lib/tipos";

const SERIES = [
  { tipo: "entrada", nome: "Entradas", cor: "bg-pasto" },
  { tipo: "saida", nome: "Saídas", cor: "bg-saida" },
] as const;

/** Entradas e saídas dos últimos seis meses. */
export function GraficoMovimento({ movimentos }: { movimentos: Movimento[] }) {
  const agora = new Date();
  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(agora.getFullYear(), agora.getMonth() - 5 + i, 1);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    // Animais que já estavam na fazenda não contam como entrada do mês.
    const doMes = movimentos.filter((m) => m.data.startsWith(chave) && m.motivo !== "inicial");
    return {
      chave,
      nome: nomeDoMes(d),
      entrada: doMes.filter((m) => m.tipo === "entrada").length,
      saida: doMes.filter((m) => m.tipo === "saida").length,
    };
  });
  const maximo = Math.max(1, ...meses.flatMap((m) => [m.entrada, m.saida]));

  return (
    <figure>
      <figcaption className="mb-4 flex gap-5 text-[0.9375rem] font-medium">
        {SERIES.map((s) => (
          <span key={s.tipo} className="flex items-center gap-2">
            <span className={`size-3 rounded-sm ${s.cor}`} aria-hidden /> {s.nome}
          </span>
        ))}
      </figcaption>
      <ul className="grid grid-cols-6 gap-1">
        {meses.map((m) => (
          <li key={m.chave} className="text-center" title={`${m.nome}: ${m.entrada} entradas, ${m.saida} saídas`}>
            <span className="sr-only">
              {m.nome}: {m.entrada} entradas, {m.saida} saídas
            </span>
            <div aria-hidden className="flex h-40 items-end justify-center gap-0.5 border-b border-linha">
              {SERIES.map((s) => (
                <div key={s.tipo} className="flex h-full w-5 flex-col justify-end sm:w-7">
                  {m[s.tipo] > 0 && (
                    <>
                      <span className="text-sm font-semibold tabular-nums">{m[s.tipo]}</span>
                      <span className={`rounded-t ${s.cor}`} style={{ height: `${(m[s.tipo] / maximo) * 82}%` }} />
                    </>
                  )}
                </div>
              ))}
            </div>
            <span aria-hidden className="mt-1.5 block text-sm text-suave">
              {m.nome}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

const L = 320;
const A = 165;
const M = { topo: 26, lado: 26, base: 44 };

/** Evolução do peso; precisa de pelo menos duas pesagens em dias diferentes. */
export function GraficoPeso({ pesagens }: { pesagens: Pesagem[] }) {
  const primeira = pesagens[0];
  const ultima = pesagens.at(-1);
  if (!primeira || !ultima || primeira.data === ultima.data) return null;

  const t0 = deDia(primeira.data).getTime();
  const t1 = deDia(ultima.data).getTime();
  const pesos = pesagens.map((p) => p.pesoKg);
  const min = Math.min(...pesos);
  const faixa = Math.max(...pesos) - min || 1;
  const pontos = pesagens.map((p) => ({
    ...p,
    x: M.lado + ((deDia(p.data).getTime() - t0) / (t1 - t0)) * (L - 2 * M.lado),
    y: A - M.base - ((p.pesoKg - min) / faixa) * (A - M.topo - M.base),
  }));

  return (
    <svg
      viewBox={`0 0 ${L} ${A}`}
      className="w-full"
      role="img"
      aria-label={`Peso de ${formatarKg(primeira.pesoKg)} em ${formatarData(primeira.data)} para ${formatarKg(ultima.pesoKg)} em ${formatarData(ultima.data)}`}
    >
      <line x1={M.lado} x2={L - M.lado} y1={A - 20} y2={A - 20} className="stroke-linha" />
      <polyline
        points={pontos.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        className="stroke-pasto"
      />
      {pontos.map((p, i) => {
        const ponta = i === 0 || i === pontos.length - 1;
        return (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r={4.5} strokeWidth={2} className="fill-pasto stroke-white" />
            {/* Área de toque maior que o ponto. */}
            <circle cx={p.x} cy={p.y} r={14} fill="transparent">
              <title>{`${formatarData(p.data)}: ${formatarKg(p.pesoKg)}`}</title>
            </circle>
            {ponta && (
              <text
                x={p.x}
                // Se a linha sobe a partir daqui, o texto vai para baixo dela.
                y={i === 0 && pontos[1].y < p.y ? p.y + 18 : p.y - 11}
                textAnchor={i === 0 ? "start" : "end"}
                dx={i === 0 ? -8 : 8}
                className="fill-tinta text-[13px] font-semibold"
              >
                {formatarKg(p.pesoKg)}
              </text>
            )}
          </g>
        );
      })}
      <text x={M.lado - 8} y={A - 5} className="fill-suave text-[11px]">
        {formatarData(primeira.data)}
      </text>
      <text x={L - M.lado + 8} y={A - 5} textAnchor="end" className="fill-suave text-[11px]">
        {formatarData(ultima.data)}
      </text>
    </svg>
  );
}
