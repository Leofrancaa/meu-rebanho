"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { sairDaConta } from "@/lib/dados";
import { useExecutar } from "@/telas/Acesso";
import { Confirmar } from "./Folha";

/** Botão de sair da conta, com a confirmação. A aparência muda conforme o lugar. */
export function BotaoSair({ className, children }: { className: string; children: React.ReactNode }) {
  const { ocupado, executar } = useExecutar();
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" disabled={ocupado} onClick={() => setAberto(true)} className={className}>
        <LogOut className="size-5" aria-hidden /> {children}
      </button>
      {aberto && (
        <Confirmar
          titulo="Sair da conta?"
          texto="O rebanho continua guardado, mas para abrir o app neste aparelho será preciso internet, usuário e senha."
          acao="Sair"
          ocupado={ocupado}
          aoFechar={() => setAberto(false)}
          aoConfirmar={() => executar(sairDaConta)}
        />
      )}
    </>
  );
}
