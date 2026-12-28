"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { repositorio, sincronizador } from "@/lib/dados";
import type { Animal, Entrada, Estado, Movimento, Pesagem, Saida } from "@/lib/tipos";

/** Animal com tudo o que as telas precisam já calculado. */
export interface AnimalCompleto extends Animal {
  /** Da mais antiga para a mais nova. */
  pesagens: Pesagem[];
  pesoAtual?: number;
  /** Ganho médio diário, em kg, da primeira à última pesagem. */
  ganhoDiario?: number;
  entrada?: Entrada;
  saida?: Saida;
}

export type MovimentoComAnimal = Movimento & { animal: AnimalCompleto };

interface Dados {
  situacao: "carregando" | "pronto" | "erro";
  nomeFazenda: string;
  animais: AnimalCompleto[];
  /** Só os que estão na fazenda. */
  rebanho: AnimalCompleto[];
  /** Do mais novo para o mais antigo. */
  movimentos: MovimentoComAnimal[];
  /** Executa uma gravação e atualiza as telas. */
  gravar: <T>(acao: (r: typeof repositorio) => Promise<T>) => Promise<T>;
}

const Contexto = createContext<Dados | null>(null);

export function useDados() {
  const dados = useContext(Contexto);
  if (!dados) throw new Error("useDados precisa estar dentro de <DadosProvider>");
  return dados;
}

/** Situação da cópia na nuvem. */
export const useNuvem = () =>
  useSyncExternalStore(
    sincronizador.assinar,
    () => sincronizador.estado,
    () => sincronizador.estado
  );

const MS_DIA = 86_400_000;
const porData = (a: { data: string; criadoEm: number }, b: { data: string; criadoEm: number }) =>
  a.data.localeCompare(b.data) || a.criadoEm - b.criadoEm;

function agrupar<T extends { animalId: string }>(itens: T[]) {
  const mapa = new Map<string, T[]>();
  for (const i of itens) {
    const grupo = mapa.get(i.animalId);
    if (grupo) grupo.push(i);
    else mapa.set(i.animalId, [i]);
  }
  return mapa;
}

function montar(estado: Estado) {
  const pesagens = agrupar(estado.pesagens);
  const movs = agrupar(estado.movimentos);

  const animais = estado.animais
    .map((a): AnimalCompleto => {
      const ps = (pesagens.get(a.id) ?? []).sort(porData);
      const ms = movs.get(a.id) ?? [];
      const primeira = ps[0];
      const ultima = ps.at(-1);
      const dias = primeira && ultima ? (Date.parse(ultima.data) - Date.parse(primeira.data)) / MS_DIA : 0;
      return {
        ...a,
        pesagens: ps,
        pesoAtual: ultima?.pesoKg,
        ganhoDiario: primeira && ultima && dias > 0 ? (ultima.pesoKg - primeira.pesoKg) / dias : undefined,
        entrada: ms.find((m) => m.tipo === "entrada"),
        saida: ms.find((m) => m.tipo === "saida"),
      };
    })
    .sort((a, b) => a.numero.localeCompare(b.numero, "pt-BR", { numeric: true }));

  const porId = new Map(animais.map((a) => [a.id, a]));
  const movimentos = estado.movimentos
    .flatMap((m): MovimentoComAnimal[] => {
      const animal = porId.get(m.animalId);
      return animal ? [{ ...m, animal }] : [];
    })
    .sort((a, b) => porData(b, a));

  return { animais, rebanho: animais.filter((a) => !a.saida), movimentos };
}

const VAZIO: Estado = { nomeFazenda: "", animais: [], pesagens: [], movimentos: [] };

export function DadosProvider({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState(VAZIO);
  const [situacao, setSituacao] = useState<Dados["situacao"]>("carregando");

  const recarregar = useCallback(async () => {
    try {
      setEstado(await repositorio.carregar());
      setSituacao("pronto");
    } catch (erro) {
      console.error(erro);
      setSituacao("erro");
    }
  }, []);

  useEffect(() => {
    // Também recarrega ao voltar para o app, caso outra aba tenha mudado algo.
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void recarregar();
    };
    // Sem os exemplos o app funciona igual, então uma falha não impede a abertura.
    repositorio.prepararPrimeiroUso().catch(console.error).finally(aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [recarregar]);

  useEffect(() => {
    const sincronizar = () => {
      if (document.visibilityState === "visible") void sincronizador.sincronizar();
    };
    sincronizador.aoReceber = () => void recarregar();
    sincronizador.abrir().catch(console.error).finally(sincronizar);
    const relogio = setInterval(sincronizar, 60_000);
    window.addEventListener("online", sincronizar);
    document.addEventListener("visibilitychange", sincronizar);
    return () => {
      sincronizador.aoReceber = undefined;
      clearInterval(relogio);
      window.removeEventListener("online", sincronizar);
      document.removeEventListener("visibilitychange", sincronizar);
    };
  }, [recarregar]);

  const gravar = useCallback<Dados["gravar"]>(
    async (acao) => {
      const resultado = await acao(repositorio);
      await recarregar();
      void sincronizador.sincronizar();
      // Pede ao navegador para não apagar os dados quando faltar espaço.
      void navigator.storage?.persist?.();
      return resultado;
    },
    [recarregar]
  );

  const valor = useMemo(
    () => ({ situacao, nomeFazenda: estado.nomeFazenda, ...montar(estado), gravar }),
    [situacao, estado, gravar]
  );
  return <Contexto value={valor}>{children}</Contexto>;
}
