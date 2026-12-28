"use client";

import { Copy, LogOut, RefreshCw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Botao } from "@/components/Botao";
import { Campo } from "@/components/Campos";
import { useDados, useNuvem } from "@/components/Dados";
import { Confirmar } from "@/components/Folha";
import { Carregando, Pagina } from "@/components/Pagina";
import { ligarFazenda, nuvem, sincronizador } from "@/lib/dados";
import { plural } from "@/lib/formato";

type Executar = (acao: () => Promise<unknown>, mensagem?: string) => Promise<void>;

export function TelaConta() {
  const token = useSearchParams().get("token");
  const { situacao } = useDados();
  const { conta, situacao: nuvemEsta } = useNuvem();
  const avisar = useAviso();
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  /** E-mail de quem entrou mas ainda não tem fazenda. */
  const [semFazenda, setSemFazenda] = useState<string | null>(null);

  const executar: Executar = async (acao, mensagem) => {
    setOcupado(true);
    try {
      await acao();
      if (mensagem) avisar(mensagem);
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
    } finally {
      setOcupado(false);
    }
  };

  async function depoisDeEntrar(email: string) {
    const fazenda = await nuvem.minhaFazenda();
    if (!fazenda) return setSemFazenda(email);
    await ligarFazenda(email, fazenda);
    avisar("Pronto, seus dados estão na nuvem");
  }

  const props = { ocupado, executar };
  return (
    <Pagina titulo="Conta" voltar="/ajustes" estreita>
      {situacao === "carregando" ? (
        <Carregando />
      ) : token ? (
        <NovaSenha {...props} token={token} aoTrocar={() => router.replace("/conta")} />
      ) : semFazenda ? (
        <EscolherFazenda {...props} email={semFazenda} aoEscolher={() => setSemFazenda(null)} />
      ) : conta && nuvemEsta !== "semSessao" ? (
        <Ligada {...props} />
      ) : (
        <Entrar {...props} aoEntrar={depoisDeEntrar} />
      )}
    </Pagina>
  );
}

interface PropsPasso {
  ocupado: boolean;
  executar: Executar;
}

function Formulario({ aoEnviar, children }: { aoEnviar: () => void; children: React.ReactNode }) {
  return (
    <form
      className="cartao grid gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        aoEnviar();
      }}
    >
      {children}
    </form>
  );
}

const TEXTOS = {
  entrar: { titulo: "Entrar", botao: "Entrar" },
  criar: { titulo: "Criar conta", botao: "Criar conta" },
  esqueci: { titulo: "Esqueci a senha", botao: "Enviar link por e-mail" },
};

function Entrar({ ocupado, executar, aoEntrar }: PropsPasso & { aoEntrar: (email: string) => Promise<void> }) {
  const { conta } = useNuvem();
  const [modo, setModo] = useState<keyof typeof TEXTOS>("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState(conta?.email ?? "");
  const [senha, setSenha] = useState("");

  function enviar() {
    const e = email.trim().toLowerCase();
    if (modo === "esqueci")
      return executar(async () => {
        await nuvem.pedirNovaSenha(e, `${window.location.origin}/conta/`);
        setModo("entrar");
      }, "Se houver conta com este e-mail, o link chega em instantes");
    return executar(async () => {
      if (modo === "criar") await nuvem.criarConta(nome.trim(), e, senha);
      else await nuvem.entrar(e, senha);
      await aoEntrar(e);
    });
  }

  return (
    <div className="grid gap-5">
      <p className="text-suave">
        {conta
          ? "Entre de novo para voltar a enviar seus registros. O que você cadastrou continua neste aparelho."
          : "Com uma conta, os registros ficam guardados na nuvem e aparecem nos outros aparelhos da fazenda. O que já está neste aparelho vai junto."}
      </p>
      <Formulario aoEnviar={enviar}>
        <h2 className="text-lg font-bold">{TEXTOS[modo].titulo}</h2>
        {modo === "criar" && (
          <Campo rotulo="Seu nome" value={nome} aoMudar={setNome} required maxLength={80} autoComplete="name" />
        )}
        <Campo
          rotulo="E-mail"
          type="email"
          value={email}
          aoMudar={setEmail}
          required
          autoComplete="email"
          autoCapitalize="none"
        />
        {modo !== "esqueci" && (
          <Campo
            rotulo={modo === "criar" ? "Senha (8 caracteres ou mais)" : "Senha"}
            type="password"
            value={senha}
            aoMudar={setSenha}
            required
            minLength={modo === "criar" ? 8 : undefined}
            autoComplete={modo === "criar" ? "new-password" : "current-password"}
          />
        )}
        <Botao type="submit" disabled={ocupado}>
          {ocupado ? "Aguarde…" : TEXTOS[modo].botao}
        </Botao>
        {modo === "entrar" && (
          <button
            type="button"
            className="min-h-11 font-semibold text-pasto underline-offset-4 hover:underline"
            onClick={() => setModo("esqueci")}
          >
            Esqueci a senha
          </button>
        )}
      </Formulario>
      <Botao tom="contorno" onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}>
        {modo === "entrar" ? "Ainda não tenho conta" : "Já tenho conta"}
      </Botao>
    </div>
  );
}

function NovaSenha({ ocupado, executar, token, aoTrocar }: PropsPasso & { token: string; aoTrocar: () => void }) {
  const [senha, setSenha] = useState("");
  return (
    <Formulario
      aoEnviar={() =>
        executar(async () => {
          await nuvem.trocarSenha(token, senha);
          aoTrocar();
        }, "Senha trocada. Agora entre com ela")
      }
    >
      <Campo
        rotulo="Senha nova (8 caracteres ou mais)"
        type="password"
        value={senha}
        aoMudar={setSenha}
        required
        minLength={8}
        autoComplete="new-password"
      />
      <Botao type="submit" disabled={ocupado}>
        Trocar senha
      </Botao>
    </Formulario>
  );
}

function EscolherFazenda({
  ocupado,
  executar,
  email,
  aoEscolher,
}: PropsPasso & { email: string; aoEscolher: () => void }) {
  const { nomeFazenda, animais } = useDados();
  const [nome, setNome] = useState(nomeFazenda);
  const [codigo, setCodigo] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const daqui = animais.filter((a) => !a.exemplo).length;

  const entrar = () =>
    executar(async () => {
      setConfirmar(false);
      await ligarFazenda(email, await nuvem.entrarNaFazenda(codigo));
      aoEscolher();
    }, "Pronto, você está na fazenda");

  return (
    <div className="grid gap-5">
      <Formulario
        aoEnviar={() =>
          executar(async () => {
            await ligarFazenda(email, await nuvem.criarFazenda(nome));
            aoEscolher();
          }, "Fazenda criada. Seus dados estão na nuvem")
        }
      >
        <h2 className="text-lg font-bold">Começar uma fazenda</h2>
        <Campo rotulo="Nome da fazenda" value={nome} aoMudar={setNome} required maxLength={60} />
        <Botao type="submit" disabled={ocupado}>
          Criar fazenda
        </Botao>
      </Formulario>
      <Formulario aoEnviar={() => (daqui > 0 ? setConfirmar(true) : void entrar())}>
        <h2 className="text-lg font-bold">Entrar em uma fazenda que já existe</h2>
        <p className="-mt-2 text-suave">Peça o código a quem já usa. Ele fica em Ajustes, na tela Conta.</p>
        <Campo
          rotulo="Código da fazenda"
          value={codigo}
          aoMudar={setCodigo}
          required
          autoCapitalize="characters"
          maxLength={20}
        />
        <Botao tom="contorno" type="submit" disabled={ocupado}>
          Entrar na fazenda
        </Botao>
      </Formulario>
      {confirmar && (
        <Confirmar
          titulo="Juntar os animais daqui?"
          texto={`Este aparelho tem ${plural(daqui, "animal", "animais")}. Tudo será somado ao rebanho da fazenda e vai aparecer para todos. Se for só teste, cancele e exclua antes.`}
          acao="Juntar"
          tom="entrada"
          ocupado={ocupado}
          aoFechar={() => setConfirmar(false)}
          aoConfirmar={entrar}
        />
      )}
    </div>
  );
}

const SITUACOES = {
  enviando: "Enviando…",
  semInternet: "Sem conexão com a nuvem. O envio continua sozinho quando a internet voltar.",
  semSessao: "",
  erro: "O envio falhou. Vamos tentar de novo em um minuto. Seus registros continuam neste aparelho.",
};

function Ligada({ ocupado, executar }: PropsPasso) {
  const { conta, situacao, pendentes, recusados } = useNuvem();
  const { nomeFazenda } = useDados();
  const avisar = useAviso();
  const [sair, setSair] = useState(false);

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
        <p className="mt-1 break-words text-suave">{conta.email}</p>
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

      <Botao tom="neutro" disabled={ocupado} onClick={() => setSair(true)}>
        <LogOut className="size-5" aria-hidden /> Sair da conta
      </Botao>
      {sair && (
        <Confirmar
          titulo="Sair da conta?"
          texto="O rebanho continua neste aparelho, mas os registros novos só vão para a nuvem quando você entrar de novo."
          acao="Sair"
          ocupado={ocupado}
          aoFechar={() => setSair(false)}
          aoConfirmar={() =>
            executar(async () => {
              await nuvem.sair();
              await sincronizador.sincronizar();
              setSair(false);
            })
          }
        />
      )}
    </div>
  );
}
