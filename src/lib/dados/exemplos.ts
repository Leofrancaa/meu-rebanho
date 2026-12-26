import { paraDia } from "../formato";
import { prepararFoto } from "../foto";
import type { Animal, Categoria, Entrada, FotoPronta, MotivoEntrada, MotivoSaida, Movimento, Pesagem, Saida } from "../tipos";

type Linha = [
  numero: string,
  categoria: Categoria,
  raca: string,
  lote: string,
  /** Nome da ilustração em public/exemplos. */
  desenho: string,
  motivo: MotivoEntrada,
  /** Pesagens como [dias atrás, kg]; a primeira é a entrada. */
  pesos: [number, number][],
  saida?: [diasAtras: number, motivo: MotivoSaida, kg?: number, valor?: number],
];

const LINHAS: Linha[] = [
  ["0101", "Boi", "Nelore", "Pasto da represa", "nelore", "compra", [[168, 342], [110, 389], [52, 431], [6, 468]]],
  ["0102", "Boi", "Nelore", "Pasto da represa", "nelore-2", "compra", [[168, 355], [110, 396], [52, 442], [6, 481]]],
  ["0103", "Boi", "Nelore", "Pasto da represa", "nelore", "compra", [[168, 338], [110, 377], [52, 420]], [20, "venda", 446, 4650]],
  ["0104", "Boi", "Angus x Nelore", "Pasto da represa", "cruzado", "compra", [[168, 361], [110, 410], [52, 462]], [20, "venda", 489, 5100]],
  ["0087", "Vaca", "Nelore", "Maternidade", "vaca", "inicial", [[160, 428], [40, 441]]],
  ["0088", "Vaca", "Gir", "Maternidade", "gir", "inicial", [[160, 405], [40, 412]]],
  ["0012", "Touro", "Nelore", "Pasto do fundo", "touro", "inicial", [[160, 792], [35, 815]]],
  ["0121", "Novilho", "Nelore", "Pasto novo", "nelore-2", "compra", [[96, 228], [38, 266]]],
  ["0122", "Novilho", "Nelore", "Pasto novo", "nelore", "compra", [[96, 219], [38, 251]]],
  ["0123", "Novilha", "Nelore", "Pasto novo", "vaca", "compra", [[96, 211], [38, 240]], [64, "morte"]],
  ["0131", "Bezerro", "Nelore", "Maternidade", "bezerro", "nascimento", [[66, 34], [12, 82]]],
  ["0132", "Bezerra", "Gir", "Maternidade", "bezerra", "nascimento", [[34, 31]]],
  ["0141", "Boi", "Angus x Nelore", "Pasto da represa", "cruzado", "compra", [[9, 374]]],
  ["0142", "Boi", "Angus x Nelore", "Pasto da represa", "cruzado", "compra", [[9, 381]]],
];

/** Sem a ilustração o exemplo ainda serve, então uma falha aqui não impede nada. */
async function carregarDesenho(nome: string): Promise<FotoPronta | null> {
  try {
    const resposta = await fetch(`/exemplos/${nome}.jpg`);
    return resposta.ok ? await prepararFoto(await resposta.blob()) : null;
  } catch {
    return null;
  }
}

export async function criarExemplos() {
  const nomes = [...new Set(LINHAS.map((l) => l[4]))];
  const desenhos = new Map(await Promise.all(nomes.map(async (n) => [n, await carregarDesenho(n)] as const)));
  const fotos: (FotoPronta & { id: string })[] = [];
  const animais: Animal[] = [];
  const pesagens: Pesagem[] = [];
  const movimentos: Movimento[] = [];
  const agora = Date.now();
  const dia = (atras: number) => {
    const d = new Date();
    d.setDate(d.getDate() - atras);
    return paraDia(d);
  };

  LINHAS.forEach(([numero, categoria, raca, lote, desenho, motivo, pesos, saida], i) => {
    const id = crypto.randomUUID();
    const quando = (atras: number) => agora - atras * 86_400_000 + i;
    const foto = desenhos.get(desenho);
    const fotoId = foto ? crypto.randomUUID() : undefined;
    if (foto && fotoId) fotos.push({ id: fotoId, ...foto });
    animais.push({ id, numero, categoria, raca, lote, fotoId, criadoEm: quando(pesos[0][0]), exemplo: true });

    const entrada: Entrada = {
      id: crypto.randomUUID(),
      animalId: id,
      tipo: "entrada",
      motivo,
      data: dia(pesos[0][0]),
      pesoKg: pesos[0][1],
      valor: motivo === "compra" ? Math.round(pesos[0][1] * 0.115) * 100 : undefined,
      criadoEm: quando(pesos[0][0]),
    };
    movimentos.push(entrada);

    pesos
      .filter(([atras]) => !saida || atras > saida[0])
      .forEach(([atras, pesoKg], j) =>
        pesagens.push({
          id: crypto.randomUUID(),
          animalId: id,
          data: dia(atras),
          pesoKg,
          criadoEm: quando(atras),
          movimentoId: j === 0 ? entrada.id : undefined,
        })
      );

    if (saida) {
      const [atras, motivoSaida, kg, valor] = saida;
      const mov: Saida = {
        id: crypto.randomUUID(),
        animalId: id,
        tipo: "saida",
        motivo: motivoSaida,
        data: dia(atras),
        pesoKg: kg,
        valor,
        criadoEm: quando(atras),
      };
      movimentos.push(mov);
      if (kg)
        pesagens.push({
          id: crypto.randomUUID(),
          animalId: id,
          data: mov.data,
          pesoKg: kg,
          criadoEm: mov.criadoEm,
          movimentoId: mov.id,
        });
    }
  });
  return { animais, pesagens, movimentos, fotos };
}
