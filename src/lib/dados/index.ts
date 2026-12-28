import { RepositorioIndexedDB } from "./indexeddb";
import { NuvemNeon, type Fazenda } from "./nuvem";
import type { Repositorio } from "./repositorio";
import { Sincronizador } from "./sincronizador";

export { ErroDeRegra } from "./repositorio";

const local = new RepositorioIndexedDB();

/** As telas leem e gravam sempre no aparelho, com ou sem internet. */
export const repositorio: Repositorio = local;
export const nuvem = new NuvemNeon();
export const sincronizador = new Sincronizador(local, nuvem);

/** Liga este aparelho à fazenda da conta que acabou de entrar e envia o que já havia nele. */
export async function ligarFazenda(email: string, fazenda: Fazenda) {
  await local.ligarConta({ email, fazendaId: fazenda.id, codigoConvite: fazenda.codigoConvite });
  await sincronizador.sincronizar();
}
