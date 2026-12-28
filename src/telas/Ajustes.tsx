"use client";

import { ChevronRight, Cloud, Download, HardDriveDownload, HardDriveUpload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Campo } from "@/components/Campos";
import { useDados, useNuvem } from "@/components/Dados";
import { Botao } from "@/components/Botao";
import { Confirmar } from "@/components/Folha";
import { Carregando, Pagina } from "@/components/Pagina";
import { useInstalar } from "@/components/pwa";
import { baixar } from "@/lib/arquivo";
import { hoje, plural } from "@/lib/formato";
import { AvisoExemplos } from "./Inicio";

export function TelaAjustes() {
  const { situacao, nomeFazenda, animais, gravar } = useDados();
  const { conta, situacao: nuvemEsta, pendentes } = useNuvem();
  const avisar = useAviso();
  const instalar = useInstalar();
  const seletor = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(acao: () => Promise<unknown>, mensagem: string) {
    setOcupado(true);
    try {
      await acao();
      avisar(mensagem);
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Pagina titulo="Ajustes" estreita>
      {situacao === "carregando" ? (
        <Carregando />
      ) : (
        <div className="grid gap-5">
          <NomeFazenda
            key={nomeFazenda}
            atual={nomeFazenda}
            ocupado={ocupado}
            aoSalvar={(nome) => executar(() => gravar((r) => r.salvarNomeFazenda(nome)), "Nome salvo")}
          />

          <Link href="/conta" className="cartao flex items-center gap-4 p-5 hover:bg-broto">
            <Cloud className="size-7 shrink-0 text-pasto" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold">{conta ? "Conta e nuvem" : "Salvar na nuvem"}</span>
              <span className="block break-words text-suave">
                {!conta
                  ? "Entre para guardar os dados e usar em mais de um aparelho."
                  : nuvemEsta === "semSessao"
                    ? "Entre de novo para enviar seus registros."
                    : pendentes
                      ? `${plural(pendentes, "registro", "registros")} para enviar`
                      : "Tudo salvo na nuvem"}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-suave" aria-hidden />
          </Link>

          {instalar && (
            <section className="cartao p-5">
              <h2 className="text-lg font-bold">Instalar o aplicativo</h2>
              <p className="mt-1 mb-4 text-suave">Fica na tela inicial do celular e abre mesmo sem internet.</p>
              <Botao className="w-full" onClick={instalar}>
                <Download className="size-5" aria-hidden /> Instalar
              </Botao>
            </section>
          )}

          <section className="cartao p-5">
            <h2 className="text-lg font-bold">Cópia de segurança</h2>
            <p className="mt-1 mb-4 text-suave">
              {conta
                ? "Os dados já ficam na nuvem. A cópia é uma garantia a mais, para guardar onde você quiser."
                : "Os dados ficam só neste aparelho. Baixe uma cópia de vez em quando e guarde em outro lugar. Ela também serve para passar tudo para outro celular."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Botao
                disabled={ocupado || animais.length === 0}
                onClick={() =>
                  executar(
                    () => gravar(async (r) => baixar(await r.exportarBackup(), `rebanho-${hoje()}.json`)),
                    "Cópia baixada"
                  )
                }
              >
                <HardDriveDownload className="size-5" aria-hidden /> Baixar cópia
              </Botao>
              <Botao tom="contorno" disabled={ocupado} onClick={() => seletor.current?.click()}>
                <HardDriveUpload className="size-5" aria-hidden /> Restaurar cópia
              </Botao>
            </div>
            <input
              ref={seletor}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                setArquivo(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </section>

          {animais.some((a) => a.exemplo) && (
            <div className="-mt-5">
              <AvisoExemplos />
            </div>
          )}
        </div>
      )}

      {arquivo && (
        <Confirmar
          titulo="Restaurar esta cópia?"
          texto={
            animais.length
              ? `Os dados ${conta ? "da fazenda, em todos os aparelhos" : "deste aparelho"} (${plural(animais.length, "animal", "animais")}) serão trocados pelos do arquivo ${arquivo.name}.`
              : `Os dados do arquivo ${arquivo.name} serão colocados neste aparelho.`
          }
          acao="Restaurar"
          ocupado={ocupado}
          aoFechar={() => setArquivo(null)}
          aoConfirmar={async () => {
            await executar(() => gravar((r) => r.importarBackup(arquivo)), "Cópia restaurada");
            setArquivo(null);
          }}
        />
      )}
    </Pagina>
  );
}

interface PropsNome {
  atual: string;
  ocupado: boolean;
  aoSalvar: (nome: string) => void;
}

function NomeFazenda({ atual, ocupado, aoSalvar }: PropsNome) {
  const [nome, setNome] = useState(atual);
  return (
    <form
      className="cartao grid gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        aoSalvar(nome);
      }}
    >
      <Campo rotulo="Nome da fazenda" value={nome} aoMudar={setNome} maxLength={60} />
      {nome.trim() !== atual && (
        <Botao type="submit" disabled={ocupado}>
          Salvar nome
        </Botao>
      )}
    </form>
  );
}
