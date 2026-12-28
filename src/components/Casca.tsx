"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  House,
  LayoutList,
  Plus,
  RefreshCw,
  Settings,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Acesso } from "@/telas/Acesso";
import { Cabeca } from "./Cabeca";
import { useDados, useNuvem } from "./Dados";
import { classeBotao } from "./Botao";
import { Folha } from "./Folha";
import { BotaoSair } from "./Sair";
import { registrarServiceWorker, useAtualizar, useOnline } from "./pwa";

const PAGINAS = [
  { href: "/", texto: "Início", Icone: House },
  { href: "/rebanho", texto: "Rebanho", Icone: LayoutList },
  { href: "/historico", texto: "Histórico", Icone: History },
  { href: "/ajustes", texto: "Ajustes", Icone: Settings },
];

export function BotoesRegistrar({ aoEscolher }: { aoEscolher?: () => void }) {
  return (
    <>
      <Link href="/entrada" onClick={aoEscolher} className={classeBotao("entrada")}>
        <ArrowDownToLine className="size-5" aria-hidden /> Entrada
      </Link>
      <Link href="/saida" onClick={aoEscolher} className={classeBotao("saida")}>
        <ArrowUpFromLine className="size-5" aria-hidden /> Saída
      </Link>
    </>
  );
}

export function Casca({ children }: { children: React.ReactNode }) {
  const rota = usePathname().replace(/\/$/, "") || "/";
  const { nomeFazenda, situacao } = useDados();
  const { conta, situacao: nuvemEsta } = useNuvem();
  const [registrar, setRegistrar] = useState(false);
  const atualizar = useAtualizar();
  const online = useOnline();
  // Nos formulários o rodapé é do botão de salvar.
  const formulario = rota === "/entrada" || rota === "/saida";

  useEffect(() => void registrarServiceWorker(), []);

  const ativo = (href: string) => rota === href || (href === "/rebanho" && rota === "/animal") || (href === "/ajustes" && rota === "/conta");

  // Sem internet, quem já entrou continua usando. Com o login vencido, espera a pessoa
  // terminar o formulário para não perder o que ela digitou.
  const vencida = nuvemEsta === "semSessao" && online && !formulario;
  if (situacao !== "erro" && (!conta || conta.encerrada || vencida))
    return (
      <>
        <Acesso />
        {atualizar && <AvisoVersao atualizar={atualizar} />}
      </>
    );

  return (
    <div className="lg:pl-64">
      <aside className="fundo-escuro fixed inset-y-0 left-0 hidden w-64 flex-col bg-mata p-5 text-white lg:flex">
        <div className="mb-8 flex items-center gap-3">
          <Cabeca className="size-10 shrink-0 text-brinco" />
          <p className="min-w-0 text-lg leading-tight font-bold break-words">{nomeFazenda || "Meu Rebanho"}</p>
        </div>
        <nav aria-label="Principal" className="grid gap-1">
          {PAGINAS.map(({ href, texto, Icone }) => (
            <Link
              key={href}
              href={href}
              aria-current={ativo(href) ? "page" : undefined}
              className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold text-white/80 hover:bg-white/10 aria-[current=page]:bg-white/15 aria-[current=page]:text-white"
            >
              <Icone className="size-5" aria-hidden /> {texto}
            </Link>
          ))}
          <BotaoSair className="flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold text-white/80 hover:bg-white/10">
            Sair da conta
          </BotaoSair>
        </nav>
        {/* Sobre o verde do menu, o botão verde de Entrada sumiria. */}
        <div className="mt-auto grid gap-2 [&>a:first-child]:bg-white [&>a:first-child]:text-mata [&>a:first-child]:hover:bg-broto">
          <BotoesRegistrar />
        </div>
      </aside>

      {!online && (
        <p className="flex items-center justify-center gap-2 bg-tinta px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 text-[0.9375rem] font-medium text-white">
          <WifiOff className="size-4 shrink-0" aria-hidden /> Sem internet. Pode continuar usando normalmente.
        </p>
      )}

      <main className={formulario ? "pb-8" : "pb-32 lg:pb-12"}>
        {situacao === "erro" ? (
          <div className="mx-auto max-w-md p-6 pt-24 text-center">
            <h1 className="text-2xl font-bold">Não consegui abrir os dados</h1>
            <p className="mt-2 text-suave">
              O navegador bloqueou o armazenamento deste aparelho. Se estiver em uma aba anônima, abra o app em uma
              aba normal.
            </p>
            <button className={`${classeBotao("entrada")} mt-6`} onClick={() => window.location.reload()}>
              Tentar de novo
            </button>
          </div>
        ) : (
          children
        )}
      </main>

      {atualizar && <AvisoVersao atualizar={atualizar} />}

      {!formulario && (
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {PAGINAS.slice(0, 2).map((p) => (
            <Aba key={p.href} {...p} ativo={ativo(p.href)} />
          ))}
          <button
            onClick={() => setRegistrar(true)}
            className="flex flex-col items-center justify-end gap-1 pb-2 text-[0.8125rem] font-semibold"
          >
            <span className="-mt-6 grid size-14 place-items-center rounded-full bg-brinco shadow-md ring-4 ring-white">
              <Plus className="size-7" strokeWidth={2.5} aria-hidden />
            </span>
            Registrar
          </button>
          {PAGINAS.slice(2).map((p) => (
            <Aba key={p.href} {...p} ativo={ativo(p.href)} />
          ))}
        </nav>
      )}

      {registrar && (
        <Folha titulo="O que aconteceu?" aoFechar={() => setRegistrar(false)}>
          <div className="grid grid-cols-2 gap-3 [&>a]:min-h-24 [&>a]:flex-col">
            <BotoesRegistrar aoEscolher={() => setRegistrar(false)} />
          </div>
        </Folha>
      )}
    </div>
  );
}

function AvisoVersao({ atualizar }: { atualizar: () => void }) {
  return (
    <button
      onClick={atualizar}
      className="surgir fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-30 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl bg-tinta px-4 py-3 font-semibold text-white shadow-lg lg:bottom-6"
    >
      <RefreshCw className="size-5 text-brinco" aria-hidden /> Versão nova disponível. Atualizar
    </button>
  );
}

function Aba({ href, texto, Icone, ativo }: (typeof PAGINAS)[number] & { ativo: boolean }) {
  return (
    <Link
      href={href}
      aria-current={ativo ? "page" : undefined}
      className="flex min-h-16 flex-col items-center justify-end gap-1 pb-2 text-[0.8125rem] font-semibold text-suave aria-[current=page]:text-pasto"
    >
      <Icone className="size-6" strokeWidth={ativo ? 2.5 : 2} aria-hidden />
      {texto}
    </Link>
  );
}
