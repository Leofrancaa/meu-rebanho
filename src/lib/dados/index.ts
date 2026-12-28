import { RepositorioIndexedDB } from "./indexeddb";
import { NuvemNeon, type Fazenda } from "./nuvem";
import type { Repositorio } from "./repositorio";
import { Sincronizador } from "./sincronizador";

export { normalizarUsuario } from "./nuvem";
export { ErroDeRegra } from "./repositorio";

const local = new RepositorioIndexedDB();

/** As telas leem e gravam sempre no aparelho, com ou sem internet. */
export const repositorio: Repositorio = local;
export const nuvem = new NuvemNeon();
export const sincronizador = new Sincronizador(local, nuvem);

/** O rebanho continua guardado no aparelho, mas só abre quando alguém entrar de novo. */
export async function sairDaConta() {
  await nuvem.sair();
  await local.encerrarConta();
  await sincronizador.sincronizar();
}

/** Liga este aparelho à fazenda da conta que acabou de entrar e envia o que já havia nele. */
export async function ligarFazenda(usuario: string, fazenda: Fazenda) {
  await local.ligarConta({ usuario, fazendaId: fazenda.id, codigoConvite: fazenda.codigoConvite });
  await sincronizador.sincronizar();
}
