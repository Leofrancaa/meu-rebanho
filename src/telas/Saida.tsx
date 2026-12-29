"use client";

import { Check, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Brinco } from "@/components/Brinco";
import { Campo, Escolha } from "@/components/Campos";
import { CamposValor } from "@/components/CamposValor";
import { useDados } from "@/components/Dados";
import { Botao } from "@/components/Botao";
import { Foto } from "@/components/Foto";
import { Carregando, Pagina } from "@/components/Pagina";
import { formatarKg, formatarNumero, formatarReais, hoje, lerNumero, normalizar, plural, valorPelaArroba } from "@/lib/formato";
import { MOTIVOS_SAIDA, type MotivoSaida } from "@/lib/tipos";
import { erroDaData, erroDoPeso, erroDoValor, numeroOpcional, opcional } from "@/lib/validar";
import { combina } from "./Rebanho";

const MOTIVOS = Object.entries(MOTIVOS_SAIDA) as [MotivoSaida, string][];
const POR_VEZ = 60;

export function TelaSaida() {
  const router = useRouter();
  const inicial = useSearchParams().get("id");
  const { situacao, rebanho, gravar } = useDados();
  const avisar = useAviso();

  const [escolhidos, setEscolhidos] = useState<ReadonlySet<string>>(() => new Set(inicial ? [inicial] : []));
  const [escolhendo, setEscolhendo] = useState(!inicial);
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(POR_VEZ);

  const [motivo, setMotivo] = useState<MotivoSaida>("venda");
  const [data, setData] = useState<string | null>(null);
  const [pesos, setPesos] = useState<Record<string, string>>({});
  const [valor, setValor] = useState("");
  const [arroba, setArroba] = useState("");
  const [observacao, setObservacao] = useState("");
  const [conferir, setConferir] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const selecionados = rebanho.filter((a) => escolhidos.has(a.id));
  const temValor = motivo === "venda" || motivo === "abate";
  const arrobaLida = temValor ? numeroOpcional(arroba) : undefined;
  /** O valor digitado vale para todos; pela arroba, cada animal tem o seu, conforme o peso. */
  const valorDe = (a: (typeof rebanho)[number]) => {
    if (!temValor) return undefined;
    const digitado = numeroOpcional(valor);
    if (digitado !== undefined || arrobaLida === undefined) return digitado;
    const kg = numeroOpcional(pesos[a.id] ?? "") ?? a.pesoAtual;
    return kg === undefined ? undefined : valorPelaArroba(kg, arrobaLida);
  };

  if (situacao === "carregando")
    return (
      <Pagina titulo="Registrar saída" voltar="/" estreita>
        <Carregando />
      </Pagina>
    );

  if (escolhendo || selecionados.length === 0) {
    const termo = normalizar(busca);
    const lista = rebanho.filter((a) => combina(a, termo));
    const todos = lista.length > 0 && lista.every((a) => escolhidos.has(a.id));
    const alternar = (ids: string[], incluir: boolean) => {
      const novo = new Set(escolhidos);
      for (const id of ids) {
        if (incluir) novo.add(id);
        else novo.delete(id);
      }
      setEscolhidos(novo);
    };

    return (
      <Pagina titulo="Quem está saindo?" voltar="/" estreita>
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-suave" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Número, lote ou raça"
            aria-label="Buscar animal"
            className="campo pl-11"
          />
        </div>

        {lista.length === 0 ? (
          <p className="py-12 text-center text-lg font-semibold">
            {rebanho.length ? "Nenhum animal encontrado" : "Nenhum animal na fazenda"}
          </p>
        ) : (
          <>
            <button
              onClick={() => alternar(lista.map((a) => a.id), !todos)}
              className="my-1 min-h-11 font-semibold text-pasto underline-offset-4 hover:underline"
            >
              {todos ? "Desmarcar todos" : `Marcar todos (${lista.length})`}
            </button>
            <ul className="cartao divide-y divide-linha overflow-hidden">
              {lista.slice(0, limite).map((a) => (
                <li key={a.id}>
                  <label className="flex cursor-pointer items-center gap-3 p-3 has-checked:bg-palha has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-pasto">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={escolhidos.has(a.id)}
                      onChange={(e) => alternar([a.id], e.target.checked)}
                    />
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg border-2 border-suave/50 bg-white text-transparent peer-checked:border-tinta peer-checked:bg-tinta peer-checked:text-white">
                      <Check className="size-5" strokeWidth={3} aria-hidden />
                    </span>
                    <Foto fotoId={a.fotoId} numero={a.numero} className="size-13 rounded-xl" />
                    <span className="min-w-0 flex-1">
                      <Brinco numero={a.numero} />
                      <span className="block truncate text-[0.9375rem] text-suave">
                        {[a.categoria, a.lote].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {a.pesoAtual !== undefined && <span className="font-bold">{formatarKg(a.pesoAtual)}</span>}
                  </label>
                </li>
              ))}
            </ul>
            {lista.length > limite && (
              <Botao tom="contorno" className="mt-3 w-full" onClick={() => setLimite(limite + POR_VEZ)}>
                Mostrar mais
              </Botao>
            )}
          </>
        )}

        <div className="sticky bottom-0 -mx-4 mt-4 bg-chao/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:-mx-6 sm:px-6">
          <Botao
            tom="saida"
            className="w-full"
            disabled={selecionados.length === 0}
            onClick={() => {
              setEscolhendo(false);
              window.scrollTo({ top: 0 });
            }}
          >
            {selecionados.length
              ? `Continuar com ${plural(selecionados.length, "animal", "animais")}`
              : "Escolha os animais"}
          </Botao>
        </div>
      </Pagina>
    );
  }

  const dia = data ?? hoje();
  const erroValor = temValor && (erroDoValor(valor) || erroDoValor(arroba));

  async function salvar() {
    const pesoRuim = selecionados.some((a) => erroDoPeso(pesos[a.id] ?? "", false));
    if (erroDaData(dia) || erroValor || pesoRuim) {
      setConferir(true);
      avisar("Confira os campos em vermelho", "erro");
      return;
    }
    setOcupado(true);
    try {
      await gravar((r) =>
        r.registrarSaida({
          animais: selecionados.map((a) => ({ id: a.id, pesoKg: numeroOpcional(pesos[a.id] ?? ""), valor: valorDe(a) })),
          motivo,
          data: dia,
          valorArroba: arrobaLida,
          observacao: opcional(observacao),
        })
      );
      avisar(
        selecionados.length === 1
          ? `Saída do ${selecionados[0].numero} registrada`
          : `Saída de ${selecionados.length} animais registrada`
      );
      router.replace("/historico");
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
      setOcupado(false);
    }
  }

  const pesoTotal = selecionados.reduce((s, a) => s + (lerNumero(pesos[a.id] ?? "") ?? a.pesoAtual ?? 0), 0);

  const valores = selecionados.map(valorDe).filter((v) => v !== undefined);
  const semPeso = arrobaLida !== undefined && !valor.trim() ? selecionados.length - valores.length : 0;

  return (
    <Pagina titulo="Registrar saída" voltar="/" estreita>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
        className="grid gap-6"
      >
        <section>
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-lg font-bold">{plural(selecionados.length, "animal", "animais")}</h2>
            <button
              type="button"
              onClick={() => setEscolhendo(true)}
              className="min-h-11 font-semibold text-pasto underline-offset-4 hover:underline"
            >
              Mudar seleção
            </button>
          </div>
          <ul className="cartao divide-y divide-linha overflow-hidden">
            {selecionados.map((a) => {
              const erro = conferir ? erroDoPeso(pesos[a.id] ?? "", false) : undefined;
              return (
                <li key={a.id} className="flex items-center gap-3 p-3">
                  <Foto fotoId={a.fotoId} numero={a.numero} className="size-13 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <Brinco numero={a.numero} />
                    {a.pesoAtual !== undefined && (
                      <span className="block text-[0.9375rem] text-suave">Último: {formatarKg(a.pesoAtual)}</span>
                    )}
                  </span>
                  <span className="w-32">
                    <span className="relative block">
                      <input
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`Peso de saída do ${a.numero}, em kg`}
                        aria-invalid={Boolean(erro)}
                        placeholder="Peso"
                        value={pesos[a.id] ?? ""}
                        onChange={(e) => setPesos({ ...pesos, [a.id]: e.target.value })}
                        className="campo pr-10"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-suave">
                        kg
                      </span>
                    </span>
                    {erro && <span className="mt-1 block text-sm font-medium text-perigo">{erro}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[0.9375rem] text-suave">Deixe o peso em branco se não pesou na saída.</p>
        </section>

        <Escolha rotulo="Por que está saindo?" opcoes={MOTIVOS} value={motivo} aoMudar={setMotivo} />

        {temValor && (
          <CamposValor
            arroba={arroba}
            valor={valor}
            aoMudarArroba={setArroba}
            aoMudarValor={setValor}
            conferir={conferir}
            calculado={selecionados.length === 1 ? valorDe(selecionados[0]) : undefined}
          />
        )}
        <Campo
          rotulo="Data da saída"
          type="date"
          value={dia}
          max={hoje()}
          aoMudar={setData}
          erro={conferir ? erroDaData(dia) : undefined}
        />
        <Campo
          rotulo="Observação (opcional)"
          value={observacao}
          aoMudar={setObservacao}
          placeholder={temValor ? "Nome do comprador, frigorífico..." : undefined}
        />

        <div>
          <p className="mb-3 flex flex-wrap justify-between gap-x-4 font-semibold">
            <span>Peso total: {formatarNumero(pesoTotal)} kg</span>
            {valores.length > 0 && <span>Total: {formatarReais(valores.reduce((s, v) => s + v, 0))}</span>}
          </p>
          {semPeso > 0 && (
            <p className="mb-3 text-[0.9375rem] text-suave">
              {plural(semPeso, "animal sem peso fica", "animais sem peso ficam")} sem valor. Digite o peso para calcular.
            </p>
          )}
          <Botao type="submit" tom="saida" className="w-full" disabled={ocupado}>
            {ocupado ? "Salvando..." : "Confirmar saída"}
          </Botao>
        </div>
      </form>
    </Pagina>
  );
}
