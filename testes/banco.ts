import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

/** Postgres em memória com o mesmo `auth.uid()` e os papéis que o Neon oferece. */
export async function bancoDeTeste() {
  const pg = new PGlite();
  await pg.exec(`
    create role authenticated;
    create role anonymous;
    create schema auth;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('teste.usuario', true), '')::uuid $$;
    grant usage on schema auth to public;
    create schema neon_auth;
    create table neon_auth."user" (id uuid primary key default gen_random_uuid(), email text unique, senha text);
    create table neon_auth.verification (identifier text, value text);
    alter default privileges in schema public grant all on tables to authenticated;
  `);
  await pg.exec(await readFile("banco/esquema.sql", "utf8"));
  await pg.exec(await readFile("banco/login.sql", "utf8"));

  const como = <T>(usuario: string | null, sql: string, valores: unknown[] = []) =>
    pg.transaction(async (tx) => {
      await tx.query("select set_config('teste.usuario', $1, true)", [usuario ?? ""]);
      await tx.exec("set local role authenticated");
      return (await tx.query<T>(sql, valores)).rows;
    });

  return {
    pg,
    como,
    /** Chama uma função do banco como a API faz: parâmetros por nome, resposta em JSON. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- o formato depende da função
    async chamar(usuario: string | null, funcao: string, args: Record<string, unknown>): Promise<any> {
      const nomes = Object.keys(args);
      const lista = nomes.map((n, i) => `${n} => $${i + 1}`).join(", ");
      const linhas = await como<{ r: unknown }>(
        usuario,
        `select public.${funcao}(${lista}) as r`,
        nomes.map((n) => args[n])
      );
      return linhas[0].r;
    },
  };
}
export type BancoDeTeste = Awaited<ReturnType<typeof bancoDeTeste>>;
