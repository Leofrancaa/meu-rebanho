import type { MovimentoComAnimal } from "@/components/Dados";
import { nomeDoMotivo } from "@/components/ItemMovimento";
import { formatarData, hoje } from "./formato";

export function baixar(conteudo: Blob, nome: string) {
  const url = URL.createObjectURL(conteudo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function celula(v: string | number | undefined) {
  if (v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  // Texto começando com estes sinais seria lido como fórmula pela planilha.
  const texto = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${texto.replaceAll('"', '""')}"`;
}

/** Planilha no formato que o Excel em português abre direto. */
export function baixarPlanilha(movimentos: MovimentoComAnimal[]) {
  const linhas = [
    ["Data", "Tipo", "Motivo", "Número", "Categoria", "Raça", "Lote", "Peso (kg)", "Valor (R$)", "Valor da arroba (R$)", "Observação"],
    ...movimentos.map((m) => [
      formatarData(m.data),
      m.tipo === "entrada" ? "Entrada" : "Saída",
      nomeDoMotivo(m),
      m.animal.numero,
      m.animal.categoria,
      m.animal.raca,
      m.animal.lote,
      m.pesoKg,
      m.valor,
      m.valorArroba,
      m.observacao,
    ]),
  ];
  const csv = "\ufeff" + linhas.map((l) => l.map(celula).join(";")).join("\r\n");
  baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), `movimentos-${hoje()}.csv`);
}
