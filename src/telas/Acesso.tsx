"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Botao } from "@/components/Botao";
import { Cabeca } from "@/components/Cabeca";
import { Campo } from "@/components/Campos";
import { useDados, useNuvem } from "@/components/Dados";
import { Confirmar } from "@/components/Folha";
import { Carregando } from "@/components/Pagina";
import { useOnline } from "@/components/pwa";
import { ErroDeRegra, ligarFazenda, normalizarUsuario, nuvem } from "@/lib/dados";
import { plural } from "@/lib/formato";

const USUARIO = /^[a-z0-9._-]{3,30}$/;

interface PropsPasso {
  ocupado: boolean;
  executar: (acao: () => Promise<unknown>, mensagem?: string) => Promise<void>;
}

export function useExecutar(): PropsPasso {
  const avisar = useAviso();
  const [ocupado, setOcupado] = useState(false);
  return {
    ocupado,
    async executar(acao, mensagem) {
      setOcupado(true);
      try {
        await acao();
        if (mensagem) avisar(mensagem);
      } catch (erro) {
        avisar(mensagemDeErro(erro), "erro");
      } finally {
        setOcupado(false);
      }
    },
  };
}

/** Primeira tela do app. Nada mais abre antes de entrar. */
export function Acesso() {
  const { situacao } = useDados();
  const { conta } = useNuvem();
  return (
    <main className="mx-auto max-w-md px-4 pt-[calc(env(safe-area-inset-top)+2.5rem)] pb-12">
      <div className="mb-8 flex items-center justify-center gap-3">
        <Cabeca className="size-12 text-pasto" />
        <h1 className="text-[1.75rem] leading-tight font-bold">Meu Rebanho</h1>
      </div>
      {situacao === "carregando" || conta === undefined ? (
        <Carregando />
      ) : (
        <Suspense fallback={<Carregando />}>
          <Passos />
        </Suspense>
      )}
    </main>
  );
}

function Passos() {
  const token = useSearchParams().get("token");
  const { conta } = useNuvem();
  const avisar = useAviso();
  const router = useRouter();
  const props = useExecutar();
  const [usuario, setUsuario] = useState(conta?.usuario ?? "");
  const [semFazenda, setSemFazenda] = useState(false);

  async function depoisDeEntrar(u: string) {
    setUsuario(u);
    const fazenda = await nuvem.minhaFazenda();
    if (!fazenda) return setSemFazenda(true);
    await ligarFazenda(u, fazenda);
    avisar("Pronto, você entrou");
  }

  if (token)
    return (
      <NovaSenha
        {...props}
        token={token}
        aoTrocar={(u) => {
          setUsuario(u);
          router.replace("/");
        }}
      />
    );
  if (semFazenda) return <EscolherFazenda {...props} usuario={usuario} aoEscolher={() => setSemFazenda(false)} />;
  return <Entrar {...props} inicial={usuario} aoEntrar={depoisDeEntrar} />;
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
  esqueci: { titulo: "Recuperar a conta", botao: "Enviar link por e-mail" },
};

function Entrar({
  ocupado,
  executar,
  inicial,
  aoEntrar,
}: PropsPasso & { inicial: string; aoEntrar: (usuario: string) => Promise<void> }) {
  const { conta } = useNuvem();
  const { animais } = useDados();
  const online = useOnline();
  const [modo, setModo] = useState<keyof typeof TEXTOS>("entrar");
  const [usuario, setUsuario] = useState(inicial);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  // Animais cadastrados antes de o app pedir conta.
  const daqui = conta ? 0 : animais.filter((a) => !a.exemplo).length;

  function enviar() {
    if (modo === "esqueci")
      return executar(async () => {
        await nuvem.pedirNovaSenha(email.trim().toLowerCase(), `${window.location.origin}/conta/`);
        setModo("entrar");
      }, "Se houver conta com este e-mail, o link chega em instantes");
    return executar(async () => {
      const u = normalizarUsuario(usuario);
      if (modo === "criar") {
        if (!USUARIO.test(u))
          throw new ErroDeRegra("O nome de usuário precisa ter de 3 a 30 letras ou números, sem espaço.");
        await nuvem.criarConta(u, email.trim().toLowerCase(), senha);
      } else await nuvem.entrar(u, senha);
      await aoEntrar(u);
    });
  }

  return (
    <div className="grid gap-5">
      {!online && (
        <p className="cartao p-4 font-medium">Sem internet. Para entrar ou criar conta, é preciso estar conectado.</p>
      )}
      {daqui > 0 && (
        <p className="cartao p-4 font-medium">
          {daqui === 1
            ? "O animal que você já cadastrou neste aparelho está guardado e vai para a sua conta."
            : `Os ${daqui} animais que você já cadastrou neste aparelho estão guardados e vão para a sua conta.`}
        </p>
      )}
      <Formulario aoEnviar={enviar}>
        <h2 className="text-lg font-bold">{TEXTOS[modo].titulo}</h2>
        {modo !== "esqueci" && (
          <Campo
            rotulo="Nome de usuário"
            value={usuario}
            aoMudar={setUsuario}
            required
            maxLength={40}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        )}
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
        {modo !== "entrar" && (
          <div>
            <Campo
              rotulo="E-mail"
              type="email"
              value={email}
              aoMudar={setEmail}
              required
              autoComplete="email"
              autoCapitalize="none"
            />
            <p className="mt-1.5 text-suave">
              {modo === "criar"
                ? "Só para recuperar a conta se você esquecer a senha."
                : "O e-mail que você informou ao criar a conta."}
            </p>
          </div>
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
            Esqueci a senha ou o usuário
          </button>
        )}
      </Formulario>
      <Botao tom="contorno" onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}>
        {modo === "entrar" ? "Criar conta" : "Já tenho conta"}
      </Botao>
    </div>
  );
}

/** Aberta pelo link do e-mail de recuperação. */
export function NovaSenha({
  ocupado,
  executar,
  token,
  aoTrocar,
}: PropsPasso & { token: string; aoTrocar: (usuario: string) => void }) {
  const [senha, setSenha] = useState("");
  return (
    <Formulario
      aoEnviar={() =>
        executar(async () => {
          aoTrocar((await nuvem.trocarSenha(token, senha)) ?? "");
        }, "Senha trocada")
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
  usuario,
  aoEscolher,
}: PropsPasso & { usuario: string; aoEscolher: () => void }) {
  const { conta } = useNuvem();
  const { nomeFazenda, animais } = useDados();
  // Se o aparelho era de outra conta, nada dela passa para esta.
  const [nome, setNome] = useState(conta ? "" : nomeFazenda);
  const [codigo, setCodigo] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const daqui = conta ? 0 : animais.filter((a) => !a.exemplo).length;

  const entrar = () =>
    executar(async () => {
      setConfirmar(false);
      await ligarFazenda(usuario, await nuvem.entrarNaFazenda(codigo));
      aoEscolher();
    }, "Pronto, você está na fazenda");

  return (
    <div className="grid gap-5">
      <Formulario
        aoEnviar={() =>
          executar(async () => {
            await ligarFazenda(usuario, await nuvem.criarFazenda(nome));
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
