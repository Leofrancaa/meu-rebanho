"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Cabeca } from "@/components/Cabeca";
import { BotoesRegistrar } from "@/components/Casca";
import { useDados, useNuvem } from "@/components/Dados";
import { Botao, classeBotao } from "@/components/Botao";
import { GraficoMovimento } from "@/components/Graficos";
import { ItemMovimento } from "@/components/ItemMovimento";
import { Carregando } from "@/components/Pagina";
import { useInstalar } from "@/components/pwa";
import { formatarArrobas, formatarKg, formatarNumero, formatarReais, normalizar, plural } from "@/lib/formato";
import { calcularSaldo } from "@/lib/saldo";

export function TelaInicio() {
  const { situacao, nomeFazenda, animais, rebanho, movimentos } = useDados();
  const instalar = useInstalar();
  const carregando = situacao === "carregando";

  const pesos = rebanho.flatMap((a) => a.pesoAtual ?? []);
  const total = pesos.reduce((s, p) => s + p, 0);
  const temExemplos = animais.some((a) => a.exemplo);

  return (
    <>
      <section className="fundo-escuro relative overflow-hidden bg-mata text-white">
        <Morros />
        <div className="relative mx-auto max-w-6xl px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-8 sm:px-6 lg:px-8 lg:pt-10">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h1 className="min-w-0 text-xl font-bold break-words">{nomeFazenda || "Meu Rebanho"}</h1>
            {instalar && (
              <button
                onClick={instalar}
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25"
              >
                <Download className="size-5" aria-hidden /> Instalar
              </button>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-10 gap-y-6">
            <p className="relative flex h-44 min-w-40 flex-col items-center justify-end rounded-[1.75rem] bg-brinco px-6 pb-4 text-tinta">
              <span aria-hidden className="absolute top-4 left-1/2 size-5 -translate-x-1/2 rounded-full bg-mata" />
              <span className="font-brinco text-8xl leading-[0.85] font-bold tabular-nums">
                {carregando ? "–" : rebanho.length}
              </span>
              <span className="mt-2 font-semibold">{rebanho.length === 1 ? "cabeça" : "cabeças"}</span>
            </p>
            {pesos.length > 0 && (
              <dl className="grid gap-4">
                <div>
                  <dt className="text-white/80">Peso médio</dt>
                  <dd className="text-3xl leading-tight font-bold">{formatarKg(total / pesos.length)}</dd>
                </div>
                <div>
                  <dt className="text-white/80">Peso do rebanho</dt>
                  <dd className="text-3xl leading-tight font-bold">{formatarNumero(Math.round(total))} kg</dd>
                  <dd className="text-white/80">cerca de {formatarArrobas(total)}</dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mt-4 grid grid-cols-2 gap-3 [&>a]:min-h-16 [&>a]:text-lg lg:hidden">
          <BotoesRegistrar />
        </div>

        {carregando ? (
          <div className="mt-6">
            <Carregando />
          </div>
        ) : animais.length === 0 ? (
          <Vazio />
        ) : (
          <>
            {temExemplos && <AvisoExemplos />}
            <NumerosRepetidos />
            {animais.some((a) => !a.exemplo) && <ConviteNuvem />}
            <Saldo />
            <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
              <section>
                <h2 className="mb-3 text-xl font-bold">Últimos 6 meses</h2>
                <div className="cartao p-4 sm:p-5">
                  <GraficoMovimento movimentos={movimentos} />
                </div>
              </section>
              <section>
                <div className="mb-3 flex items-baseline justify-between">
                  <h2 className="text-xl font-bold">Últimos registros</h2>
                  <Link href="/historico" className="-my-2 py-2 font-semibold text-pasto underline-offset-4 hover:underline">
                    Ver todos
                  </Link>
                </div>
                <ul className="cartao divide-y divide-linha overflow-hidden">
                  {movimentos.slice(0, 5).map((m) => (
                    <li key={m.id}>
                      <ItemMovimento movimento={m} />
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Saldo() {
  const { movimentos } = useDados();
  const { recebido, pago, saldo, semValor } = calcularSaldo(movimentos);
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-xl font-bold">Saldo</h2>
      <div className="cartao flex flex-wrap items-end justify-between gap-x-10 gap-y-4 p-4 sm:p-5">
        <div>
          <p className="text-4xl leading-tight font-bold tabular-nums">{formatarReais(saldo)}</p>
          <p className="text-suave">Saídas menos entradas, desde o primeiro registro</p>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <dt className="text-suave">Recebido nas saídas</dt>
            <dd className="text-xl font-bold tabular-nums">{formatarReais(recebido)}</dd>
          </div>
          <div>
            <dt className="text-suave">Pago nas entradas</dt>
            <dd className="text-xl font-bold tabular-nums">{formatarReais(pago)}</dd>
          </div>
        </dl>
        {semValor > 0 && (
          <p className="w-full border-t border-linha pt-3 text-[0.9375rem] text-suave">
            {plural(semValor, "compra ou venda sem valor ficou", "compras ou vendas sem valor ficaram")} fora da conta.
          </p>
        )}
      </div>
    </section>
  );
}

function Vazio() {
  const { gravar } = useDados();
  const { conta } = useNuvem();
  const avisar = useAviso();
  const [ocupado, setOcupado] = useState(false);

  async function exemplos() {
    setOcupado(true);
    try {
      await gravar((r) => r.incluirExemplos());
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
      setOcupado(false);
    }
  }

  return (
    <section className="cartao mx-auto mt-6 max-w-lg px-6 py-10 text-center">
      <Cabeca className="mx-auto size-20 text-pasto" />
      <h2 className="mt-4 text-2xl font-bold">Cadastre o primeiro animal</h2>
      <p className="mt-2 text-suave">Tire uma foto, digite o número do brinco e o peso. O resto é opcional.</p>
      <div className="mt-6 grid gap-3">
        <Link href="/entrada" className={classeBotao("entrada")}>
          Registrar entrada
        </Link>
        {!conta && (
          <Link href="/conta" className={classeBotao("contorno")}>
            Já tenho conta
          </Link>
        )}
        <Botao tom="neutro" disabled={ocupado} onClick={exemplos}>
          Ver com dados de exemplo
        </Botao>
      </div>
    </section>
  );
}

export function AvisoExemplos() {
  const { gravar } = useDados();
  const avisar = useAviso();

  async function apagar() {
    try {
      await gravar((r) => r.removerExemplos());
      avisar("Exemplos apagados");
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
    }
  }

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-brinco/35 px-4 py-2">
      <p className="py-1 font-medium">Você está vendo animais de exemplo.</p>
      <button onClick={apagar} className="min-h-11 font-bold underline underline-offset-4">
        Apagar exemplos
      </button>
    </div>
  );
}

/** Dois celulares sem internet podem cadastrar o mesmo número. */
function NumerosRepetidos() {
  const { rebanho } = useDados();
  const vistos = new Set<string>();
  const repetidos = new Map<string, string>();
  for (const a of rebanho) {
    if (a.exemplo) continue;
    const n = normalizar(a.numero);
    if (vistos.has(n)) repetidos.set(n, a.numero);
    vistos.add(n);
  }
  if (repetidos.size === 0) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-palha px-4 py-2">
      <p className="py-1 font-medium">
        Há mais de um animal com o número {[...repetidos.values()].join(", ")}. Abra um deles e corrija.
      </p>
      <Link href="/rebanho" className="flex min-h-11 items-center font-bold underline underline-offset-4">
        Ver o rebanho
      </Link>
    </div>
  );
}

function ConviteNuvem() {
  const { conta } = useNuvem();
  if (conta) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-broto px-4 py-2">
      <p className="py-1 font-medium">Seus dados estão só neste aparelho.</p>
      <Link href="/conta" className="flex min-h-11 items-center font-bold underline underline-offset-4">
        Salvar na nuvem
      </Link>
    </div>
  );
}

function Morros() {
  return (
    <svg
      viewBox="0 0 1200 300"
      preserveAspectRatio="xMaxYMax slice"
      className="absolute inset-0 size-full"
      aria-hidden
    >
      {/* No celular o sol ficaria atrás dos números. */}
      <circle cx="1010" cy="92" r="46" fill="#ffd43b" opacity=".9" className="max-lg:hidden" />
      <path d="M0 190C200 110 380 120 560 180s420 40 640-70v190H0z" fill="#185535" />
      <path d="M0 250c240-70 430-40 640-10s380-10 560-60v120H0z" fill="#1b6b3f" />
    </svg>
  );
}
