"use client";

import { ArrowUpFromLine, Pencil, Scale, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Brinco } from "@/components/Brinco";
import { Campo, CampoFoto } from "@/components/Campos";
import { useDados, type AnimalCompleto } from "@/components/Dados";
import { CamposDetalhes, detalhesParaDados, type Detalhes } from "@/components/Detalhes";
import { Botao, classeBotao } from "@/components/Botao";
import { Confirmar, Folha } from "@/components/Folha";
import { Foto } from "@/components/Foto";
import { GraficoPeso } from "@/components/Graficos";
import { nomeDoMotivo } from "@/components/ItemMovimento";
import { Carregando, Pagina } from "@/components/Pagina";
import { formatarArrobas, formatarData, formatarGanho, formatarKg, formatarReais, hoje, lerNumero } from "@/lib/formato";
import type { FotoPronta, Pesagem } from "@/lib/tipos";
import { erroDaData, erroDoPeso } from "@/lib/validar";

type Janela =
  | { tipo: "pesar" | "editar" | "excluir" | "desfazer" }
  | { tipo: "excluirPesagem"; pesagem: Pesagem };

export function TelaAnimal() {
  const id = useSearchParams().get("id");
  const { situacao, animais, gravar } = useDados();
  const avisar = useAviso();
  const router = useRouter();
  const [janela, setJanela] = useState<Janela | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const animal = animais.find((a) => a.id === id);
  const fechar = () => setJanela(null);

  if (!animal)
    return (
      <Pagina titulo={situacao === "carregando" ? "Animal" : "Animal não encontrado"} voltar="/rebanho" estreita>
        {situacao === "carregando" ? (
          <Carregando />
        ) : (
          <Link href="/rebanho" className={classeBotao("entrada")}>
            Ver o rebanho
          </Link>
        )}
      </Pagina>
    );

  async function executar(acao: Parameters<typeof gravar<void>>[0], mensagem: string) {
    setOcupado(true);
    try {
      await gravar(acao);
      avisar(mensagem);
      fechar();
      return true;
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const { entrada, saida } = animal;
  const fatos: [string, string | undefined][] = [
    ["Categoria", animal.categoria],
    ["Raça", animal.raca],
    ["Lote ou pasto", animal.lote],
    ["Entrada", entrada && `${nomeDoMotivo(entrada)} em ${formatarData(entrada.data)}`],
    ["Valor pago", entrada?.valor === undefined ? undefined : formatarReais(entrada.valor)],
    ["Observação", animal.observacao],
  ];

  return (
    <Pagina
      titulo="Animal"
      voltar="/rebanho"
      acao={
        <>
          <BotaoIcone rotulo="Editar" Icone={Pencil} onClick={() => setJanela({ tipo: "editar" })} />
          <BotaoIcone rotulo="Excluir" Icone={Trash2} onClick={() => setJanela({ tipo: "excluir" })} />
        </>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="cartao overflow-hidden">
          <Foto fotoId={animal.fotoId} numero={animal.numero} tamanho="grande" className="aspect-[4/3] w-full" />
          <div className="flex flex-wrap items-center justify-between gap-4 p-4">
            <Brinco numero={animal.numero} tamanho="g" />
            {animal.pesoAtual !== undefined && (
              <p className="text-right">
                <span className="block text-4xl leading-none font-bold">{formatarKg(animal.pesoAtual)}</span>
                <span className="mt-1 block text-suave">cerca de {formatarArrobas(animal.pesoAtual)}</span>
              </p>
            )}
          </div>
          {!saida && (
            <div className="grid grid-cols-2 gap-3 p-4 pt-0">
              <Botao onClick={() => setJanela({ tipo: "pesar" })}>
                <Scale className="size-5" aria-hidden /> Pesar
              </Botao>
              <Link href={`/saida?id=${animal.id}`} className={classeBotao("saida")}>
                <ArrowUpFromLine className="size-5" aria-hidden /> Saída
              </Link>
            </div>
          )}
        </div>

        <div className="grid gap-5">
          {saida && (
            <section className="rounded-[1.25rem] bg-palha p-4">
              <h2 className="text-lg font-bold">
                Saiu em {formatarData(saida.data)}: {nomeDoMotivo(saida).toLowerCase()}
              </h2>
              {saida.valor !== undefined && <p className="mt-1">{formatarReais(saida.valor)}</p>}
              {saida.observacao && <p className="mt-1 break-words">{saida.observacao}</p>}
              <button
                onClick={() => setJanela({ tipo: "desfazer" })}
                className="mt-1 flex min-h-11 items-center gap-2 font-bold underline underline-offset-4"
              >
                <Undo2 className="size-5" aria-hidden /> Desfazer saída
              </button>
            </section>
          )}

          <section className="cartao p-4">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-lg font-bold">Peso</h2>
              {animal.ganhoDiario !== undefined && (
                <p className="text-suave">
                  Ganho médio: <strong className="text-tinta">{formatarGanho(animal.ganhoDiario)}</strong>
                </p>
              )}
            </div>
            <GraficoPeso pesagens={animal.pesagens} />
            <ul className="divide-y divide-linha">
              {animal.pesagens.toReversed().map((p) => (
                <li key={p.id} className="flex min-h-12 items-center gap-3">
                  <span className="flex-1 text-suave">{formatarData(p.data)}</span>
                  <strong>{formatarKg(p.pesoKg)}</strong>
                  <span className="w-11">
                    {/* Pesos de entrada e saída fazem parte do movimento e não são apagados sozinhos. */}
                    {!p.movimentoId && (
                      <button
                        onClick={() => setJanela({ tipo: "excluirPesagem", pesagem: p })}
                        aria-label={`Excluir pesagem de ${formatarData(p.data)}`}
                        className="grid size-11 place-items-center rounded-full text-suave hover:bg-chao"
                      >
                        <Trash2 className="size-5" aria-hidden />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="cartao p-4">
            <h2 className="mb-1 text-lg font-bold">Dados</h2>
            <dl className="divide-y divide-linha">
              {fatos.map(
                ([nome, texto]) =>
                  texto && (
                    <div key={nome} className="flex justify-between gap-4 py-2.5">
                      <dt className="shrink-0 text-suave">{nome}</dt>
                      <dd className="min-w-0 text-right font-semibold break-words">{texto}</dd>
                    </div>
                  )
              )}
            </dl>
          </section>
        </div>
      </div>

      {janela?.tipo === "pesar" && (
        <FolhaPesar
          ocupado={ocupado}
          aoFechar={fechar}
          aoSalvar={(data, pesoKg) =>
            executar((r) => r.registrarPesagem({ animalId: animal.id, data, pesoKg }), "Peso registrado")
          }
        />
      )}
      {janela?.tipo === "editar" && (
        <FolhaEditar
          animal={animal}
          ocupado={ocupado}
          aoFechar={fechar}
          aoSalvar={(numero, detalhes, foto) =>
            executar(
              (r) => r.atualizarAnimal(animal.id, { numero, ...detalhesParaDados(detalhes) }, foto),
              "Alterações salvas"
            )
          }
        />
      )}
      {janela?.tipo === "excluir" && (
        <Confirmar
          titulo={`Excluir o animal ${animal.numero}?`}
          texto="A foto, os pesos e os registros dele serão apagados para sempre. Se ele saiu da fazenda, registre uma saída em vez de excluir."
          acao="Excluir"
          ocupado={ocupado}
          aoFechar={fechar}
          aoConfirmar={async () => {
            if (await executar((r) => r.excluirAnimal(animal.id), "Animal excluído")) router.replace("/rebanho");
          }}
        />
      )}
      {janela?.tipo === "desfazer" && saida && (
        <Confirmar
          titulo="Desfazer a saída?"
          texto={`O registro de saída será apagado e o animal ${animal.numero} volta para o rebanho.`}
          acao="Desfazer"
          ocupado={ocupado}
          aoFechar={fechar}
          aoConfirmar={() => executar((r) => r.desfazerSaida(saida.id), "O animal voltou para o rebanho")}
        />
      )}
      {janela?.tipo === "excluirPesagem" && (
        <Confirmar
          titulo="Excluir esta pesagem?"
          texto={`${formatarKg(janela.pesagem.pesoKg)} em ${formatarData(janela.pesagem.data)}.`}
          acao="Excluir"
          ocupado={ocupado}
          aoFechar={fechar}
          aoConfirmar={() => executar((r) => r.excluirPesagem(janela.pesagem.id), "Pesagem excluída")}
        />
      )}
    </Pagina>
  );
}

function BotaoIcone({ rotulo, Icone, onClick }: { rotulo: string; Icone: typeof Pencil; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={rotulo}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-white hover:bg-linha"
    >
      <Icone className="size-5" aria-hidden />
    </button>
  );
}

interface PropsPesar {
  ocupado: boolean;
  aoFechar: () => void;
  aoSalvar: (data: string, pesoKg: number) => void;
}

function FolhaPesar({ ocupado, aoFechar, aoSalvar }: PropsPesar) {
  const [peso, setPeso] = useState("");
  const [data, setData] = useState(hoje);
  const [conferir, setConferir] = useState(false);

  return (
    <Folha titulo="Nova pesagem" aoFechar={aoFechar}>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          const pesoKg = lerNumero(peso);
          if (erroDoPeso(peso) || erroDaData(data) || pesoKg === null) setConferir(true);
          else aoSalvar(data, pesoKg);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Campo
            rotulo="Peso"
            value={peso}
            aoMudar={setPeso}
            erro={conferir ? erroDoPeso(peso) : undefined}
            inputMode="decimal"
            unidade="kg"
            autoFocus
          />
          <Campo
            rotulo="Data"
            type="date"
            value={data}
            max={hoje()}
            aoMudar={setData}
            erro={conferir ? erroDaData(data) : undefined}
          />
        </div>
        <Botao type="submit" disabled={ocupado}>
          Salvar peso
        </Botao>
      </form>
    </Folha>
  );
}

interface PropsEditar {
  animal: AnimalCompleto;
  ocupado: boolean;
  aoFechar: () => void;
  aoSalvar: (numero: string, detalhes: Detalhes, foto?: FotoPronta | null) => void;
}

function FolhaEditar({ animal, ocupado, aoFechar, aoSalvar }: PropsEditar) {
  const [numero, setNumero] = useState(animal.numero);
  const [foto, setFoto] = useState<FotoPronta | null | undefined>();
  const [detalhes, setDetalhes] = useState<Detalhes>({
    categoria: animal.categoria,
    raca: animal.raca ?? "",
    lote: animal.lote ?? "",
    observacao: animal.observacao ?? "",
  });

  return (
    <Folha titulo="Editar animal" aoFechar={aoFechar}>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (numero.trim()) aoSalvar(numero, detalhes, foto);
        }}
      >
        <CampoFoto
          foto={foto ?? undefined}
          atual={
            foto === undefined && animal.fotoId ? (
              <Foto
                fotoId={animal.fotoId}
                numero={animal.numero}
                tamanho="grande"
                className="absolute inset-0 size-full"
              />
            ) : undefined
          }
          aoMudar={setFoto}
        />
        <Campo
          rotulo="Número do boi"
          value={numero}
          aoMudar={setNumero}
          maxLength={20}
          inputMode="numeric"
          erro={numero.trim() ? undefined : "Digite o número"}
        />
        <CamposDetalhes valor={detalhes} aoMudar={setDetalhes} />
        <Botao type="submit" disabled={ocupado}>
          Salvar alterações
        </Botao>
      </form>
    </Folha>
  );
}
