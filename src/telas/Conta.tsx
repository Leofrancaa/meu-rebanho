"use client";

import { Copy, RefreshCw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAviso } from "@/components/Aviso";
import { Botao, classeBotao } from "@/components/Botao";
import { useDados, useNuvem } from "@/components/Dados";
import { Carregando, Pagina } from "@/components/Pagina";
import { BotaoSair } from "@/components/Sair";
import { sincronizador } from "@/lib/dados";
import { plural } from "@/lib/formato";
import { NovaSenha, useExecutar } from "./Acesso";

export function TelaConta() {
  const token = useSearchParams().get("token");
  const { situacao } = useDados();
  const router = useRouter();
  const props = useExecutar();
  return (
    <Pagina titulo="Conta" voltar="/ajustes" estreita>
      {situacao === "carregando" ? (
        <Carregando />
      ) : token ? (
        <NovaSenha {...props} token={token} aoTrocar={() => router.replace("/conta")} />
      ) : (
        <Ligada />
      )}
    </Pagina>
  );
}

const SITUACOES = {
  enviando: "Enviando…",
  semInternet: "Sem conexão com a nuvem. O envio continua sozinho quando a internet voltar.",
  semSessao: "",
  erro: "O envio falhou. Vamos tentar de novo em um minuto. Seus registros continuam neste aparelho.",
};

function Ligada() {
  const { conta, situacao, pendentes, recusados } = useNuvem();
  const { nomeFazenda } = useDados();
  const avisar = useAviso();

  if (!conta) return null;

  async function copiar(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo);
      avisar("Código copiado");
    } catch {
      avisar("Não consegui copiar. Anote o código.", "erro");
    }
  }

  return (
    <div className="grid gap-5">
      <section className="cartao p-5">
        <h2 className="text-lg font-bold break-words">{nomeFazenda || "Minha fazenda"}</h2>
        <p className="mt-1 break-words text-suave">{conta.usuario}</p>
        <p className="mt-4 font-medium" role="status">
          {situacao === "parado"
            ? pendentes
              ? `${plural(pendentes, "registro espera", "registros esperam")} para ser enviado${pendentes === 1 ? "" : "s"}.`
              : "Tudo salvo na nuvem."
            : SITUACOES[situacao]}
        </p>
        {recusados > 0 && (
          <p className="mt-2 font-medium text-perigo">
            {plural(recusados, "registro não foi aceito", "registros não foram aceitos")} pela nuvem e{" "}
            {recusados === 1 ? "está" : "estão"} só neste aparelho. Baixe uma cópia de segurança em Ajustes.
          </p>
        )}
        <Botao
          tom="contorno"
          className="mt-4 w-full"
          disabled={situacao === "enviando"}
          onClick={() => void sincronizador.sincronizar()}
        >
          <RefreshCw className="size-5" aria-hidden /> Sincronizar agora
        </Botao>
      </section>

      <section className="cartao p-5">
        <h2 className="text-lg font-bold">Chamar alguém para a fazenda</h2>
        <p className="mt-1 text-suave">
          A pessoa cria a conta dela e digita este código. Ela poderá ver, registrar e apagar tudo.
        </p>
        <p className="mt-4 rounded-xl bg-chao p-4 text-center text-2xl font-bold tracking-wider break-all">
          {conta.codigoConvite}
        </p>
        <Botao className="mt-3 w-full" onClick={() => copiar(conta.codigoConvite)}>
          <Copy className="size-5" aria-hidden /> Copiar código
        </Botao>
      </section>

      <BotaoSair className={classeBotao("neutro")}>Sair da conta</BotaoSair>
    </div>
  );
}
