"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { mensagemDeErro, useAviso } from "@/components/Aviso";
import { Campo, CampoFoto, Escolha } from "@/components/Campos";
import { useDados } from "@/components/Dados";
import { CamposValor } from "@/components/CamposValor";
import { CamposDetalhes, detalhesParaDados, type Detalhes } from "@/components/Detalhes";
import { Botao } from "@/components/Botao";
import { Pagina } from "@/components/Pagina";
import { hoje, lerNumero, valorPelaArroba } from "@/lib/formato";
import { MOTIVOS_ENTRADA, type FotoPronta, type MotivoEntrada } from "@/lib/tipos";
import { erroDaData, erroDoPeso, erroDoValor, numeroOpcional } from "@/lib/validar";

const MOTIVOS = Object.entries(MOTIVOS_ENTRADA) as [MotivoEntrada, string][];

export function TelaEntrada() {
  const router = useRouter();
  const { gravar } = useDados();
  const avisar = useAviso();
  const formulario = useRef<HTMLFormElement>(null);

  const [foto, setFoto] = useState<FotoPronta>();
  const [numero, setNumero] = useState("");
  const [peso, setPeso] = useState("");
  const [motivo, setMotivo] = useState<MotivoEntrada>("compra");
  // Vazio significa "hoje", calculado na hora de mostrar e de salvar.
  const [data, setData] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [arroba, setArroba] = useState("");
  const [detalhes, setDetalhes] = useState<Detalhes>({ categoria: "Boi", raca: "", lote: "", observacao: "" });
  const [abertos, setAbertos] = useState(false);
  const [conferir, setConferir] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const pesoLido = erroDoPeso(peso) ? undefined : numeroOpcional(peso);
  const arrobaLida = numeroOpcional(arroba);
  const calculado =
    pesoLido === undefined || arrobaLida === undefined ? undefined : valorPelaArroba(pesoLido, arrobaLida);
  const erroNoValor = erroDoValor(valor) || erroDoValor(arroba);

  const erros = conferir
    ? {
        numero: numero.trim() ? undefined : "Digite o número",
        peso: erroDoPeso(peso),
        data: erroDaData(data ?? hoje()),
      }
    : {};

  async function salvar(outro: boolean) {
    const dia = data ?? hoje();
    const pesoKg = lerNumero(peso);
    if (!numero.trim() || erroDoPeso(peso) || pesoKg === null || erroDaData(dia) || erroNoValor) {
      setConferir(true);
      if (erroNoValor && motivo !== "compra") setAbertos(true);
      requestAnimationFrame(() =>
        formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      );
      return;
    }
    setOcupado(true);
    try {
      const id = await gravar((r) =>
        r.registrarEntrada({
          ...detalhesParaDados(detalhes),
          numero,
          pesoKg,
          motivo,
          data: dia,
          valor: numeroOpcional(valor) ?? calculado,
          valorArroba: arrobaLida,
          foto,
        })
      );
      avisar(`Animal ${numero.trim()} registrado`);
      if (!outro) {
        router.replace(`/animal?id=${id}`);
        return;
      }
      // Mantém motivo, data, valores e lote: em um lote eles quase sempre se repetem.
      setFoto(undefined);
      setNumero("");
      setPeso("");
      setDetalhes({ ...detalhes, observacao: "" });
      setConferir(false);
      window.scrollTo({ top: 0 });
    } catch (erro) {
      avisar(mensagemDeErro(erro), "erro");
    }
    setOcupado(false);
  }

  const camposValor = (
    <CamposValor
      arroba={arroba}
      valor={valor}
      aoMudarArroba={setArroba}
      aoMudarValor={setValor}
      conferir={conferir}
      calculado={calculado}
    />
  );

  return (
    <Pagina titulo="Registrar entrada" voltar="/" estreita>
      <form
        ref={formulario}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void salvar(false);
        }}
        className="grid gap-6"
      >
        <CampoFoto foto={foto} aoMudar={(f) => setFoto(f ?? undefined)} />

        <div className="grid grid-cols-2 gap-3">
          <Campo
            rotulo="Número do boi"
            value={numero}
            aoMudar={setNumero}
            erro={erros.numero}
            inputMode="numeric"
            maxLength={20}
            className="font-brinco text-2xl! font-bold"
          />
          <Campo
            rotulo="Peso"
            value={peso}
            aoMudar={setPeso}
            erro={erros.peso}
            inputMode="decimal"
            unidade="kg"
            className="font-brinco text-2xl! font-bold"
          />
        </div>

        <Escolha rotulo="Como chegou?" opcoes={MOTIVOS} value={motivo} aoMudar={setMotivo} />

        {motivo === "compra" && camposValor}

        <Campo
          rotulo="Data da entrada"
          type="date"
          value={data ?? hoje()}
          max={hoje()}
          aoMudar={setData}
          erro={erros.data}
          suppressHydrationWarning
        />

        <details
          open={abertos}
          onToggle={(e) => setAbertos(e.currentTarget.open)}
          className="group border-t border-linha pt-2"
        >
          <summary className="flex min-h-12 list-none items-center justify-between text-lg font-bold [&::-webkit-details-marker]:hidden">
            Mais detalhes (opcional)
            <ChevronDown className="size-6 transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="grid gap-6 pt-3">
            <CamposDetalhes valor={detalhes} aoMudar={setDetalhes} />
            {motivo !== "compra" && camposValor}
          </div>
        </details>

        <div className="grid gap-3 sm:grid-cols-2">
          <Botao type="submit" disabled={ocupado}>
            {ocupado ? "Salvando..." : "Salvar entrada"}
          </Botao>
          <Botao tom="contorno" disabled={ocupado} onClick={() => salvar(true)}>
            Salvar e registrar outro
          </Botao>
        </div>
      </form>
    </Pagina>
  );
}
