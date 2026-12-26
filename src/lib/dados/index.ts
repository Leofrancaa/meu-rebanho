import { RepositorioIndexedDB } from "./indexeddb";
import type { Repositorio } from "./repositorio";

export { ErroDeRegra } from "./repositorio";

/** Único ponto de troca: aponte para a implementação do banco de dados aqui. */
export const repositorio: Repositorio = new RepositorioIndexedDB();
