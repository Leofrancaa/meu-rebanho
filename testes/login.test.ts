import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import funcao from "../banco/funcao-login/index.mjs";
import { bancoDeTeste, type BancoDeTeste } from "./banco";

let banco: BancoDeTeste;
let cadastroFora = false;

/** Imita as três rotas do Neon Auth que a função usa. */
async function auth(rota: string, corpo: Record<string, string>) {
  const recusa = (status: number, code: string) => Response.json({ code }, { status });
  const cookie = { headers: { "set-cookie": "sessao=1; HttpOnly" } };
  if (rota === "sign-up/email") {
    if (cadastroFora) return new Response("", { status: 503 });
    const r = await banco.pg.query(
      `insert into neon_auth."user" (email, senha) values ($1, $2) on conflict do nothing returning id`,
      [corpo.email, corpo.password]
    );
    return r.rows.length ? Response.json({}, cookie) : recusa(422, "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL");
  }
  if (rota === "sign-in/email") {
    const r = await banco.pg.query(`select 1 from neon_auth."user" where email = $1 and senha = $2`, [
      corpo.email,
      corpo.password,
    ]);
    return r.rows.length ? Response.json({ user: { email: corpo.email } }, cookie) : recusa(401, "INVALID_EMAIL_OR_PASSWORD");
  }
  const r = await banco.pg.query(
    `update neon_auth."user" set senha = $1 where id::text in
      (select value from neon_auth.verification where identifier = $2) returning id`,
    [corpo.newPassword, `reset-password:${corpo.token}`]
  );
  return r.rows.length ? Response.json({ status: true }) : recusa(400, "INVALID_TOKEN");
}

beforeAll(async () => {
  banco = await bancoDeTeste();
  process.env.DATABASE_URL = "postgresql://u:s@ep-x-pooler.c-1.aws.neon.tech/neondb";
  process.env.NEON_AUTH_BASE_URL = "https://auth.teste/auth";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    const corpo = JSON.parse(init.body);
    if (url === "https://api.c-1.aws.neon.tech/sql")
      return Response.json({ rows: (await banco.pg.query(corpo.query, corpo.params)).rows });
    return auth(url.replace("https://auth.teste/auth/", ""), corpo);
  });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(async () => {
  cadastroFora = false;
  await banco.pg.exec(
    `truncate public.usuarios, public.tentativas_de_login, neon_auth."user", neon_auth.verification`
  );
});

async function pedir(operacao: string, dados: Record<string, string>) {
  const r = await funcao.fetch(
    new Request("https://f.teste/", { method: "POST", body: JSON.stringify({ operacao, ...dados }) })
  );
  return { status: r.status, corpo: await r.json(), cookies: r.headers.getSetCookie() };
}
const ze = { usuario: "ze.silva", email: "Ze@Example.com", senha: "boi-gordo" };

test("cria a conta e entra só com o nome de usuário, sem mostrar o e-mail", async () => {
  expect(await pedir("criar", ze)).toMatchObject({ status: 200, cookies: ["sessao=1; HttpOnly"] });
  const r = await pedir("entrar", { usuario: "ze.silva", senha: "boi-gordo" });
  expect(r).toEqual({ status: 200, corpo: { usuario: "ze.silva" }, cookies: ["sessao=1; HttpOnly"] });
});

test("senha errada e usuário que não existe respondem igual", async () => {
  await pedir("criar", ze);
  const errada = await pedir("entrar", { usuario: "ze.silva", senha: "x" });
  const ninguem = await pedir("entrar", { usuario: "ninguem", senha: "x" });
  expect(errada).toEqual({ status: 401, corpo: { erro: "Usuário ou senha errados." }, cookies: [] });
  expect(ninguem).toEqual(errada);
});

test("nome ou e-mail repetido é recusado sem estragar a conta que existe", async () => {
  await pedir("criar", ze);
  expect((await pedir("criar", { ...ze, email: "b@example.com" })).corpo.erro).toMatch(/já tem dono/);
  expect((await pedir("criar", { ...ze, usuario: "outro" })).corpo.erro).toMatch(/este e-mail/);
  expect((await pedir("criar", ze)).corpo.erro).toMatch(/este e-mail/);
  expect((await pedir("entrar", ze)).status).toBe(200);
});

test("nome fora do formato é recusado", async () => {
  for (const usuario of ["ab", "zé", "com espaço", "Maiuscula", ""])
    expect((await pedir("criar", { ...ze, usuario })).status).toBe(400);
});

test("cadastro que falhou no meio pode ser repetido e não prende o nome", async () => {
  cadastroFora = true;
  expect((await pedir("criar", ze)).status).toBe(503);
  cadastroFora = false;
  expect((await pedir("criar", ze)).status).toBe(200);

  cadastroFora = true;
  await pedir("criar", { ...ze, usuario: "maria", email: "m@example.com" });
  cadastroFora = false;
  await banco.pg.exec("update public.usuarios set criado_em = now() - interval '1 hour'");
  expect((await pedir("criar", { ...ze, usuario: "maria", email: "outra@example.com" })).status).toBe(200);
  expect((await pedir("entrar", ze)).status).toBe(200);
});

test("dez senhas erradas travam o nome por 15 minutos", async () => {
  await pedir("criar", ze);
  for (let i = 0; i < 10; i++) expect((await pedir("entrar", { ...ze, senha: "x" })).status).toBe(401);
  expect((await pedir("entrar", ze)).status).toBe(429);
  await banco.pg.exec("update public.tentativas_de_login set desde = now() - interval '16 minutes'");
  expect((await pedir("entrar", ze)).status).toBe(200);
});

test("trocar a senha pelo link diz qual é o usuário e destrava o nome", async () => {
  await pedir("criar", ze);
  for (let i = 0; i < 11; i++) await pedir("entrar", { ...ze, senha: "x" });
  await banco.pg.exec(
    `insert into neon_auth.verification select 'reset-password:abc', id::text from neon_auth."user"`
  );
  expect((await pedir("trocarSenha", { token: "errado", senha: "nova-senha" })).status).toBe(400);
  expect((await pedir("trocarSenha", { token: "abc", senha: "nova-senha" })).corpo).toEqual({ usuario: "ze.silva" });
  expect((await pedir("entrar", { ...ze, senha: "nova-senha" })).status).toBe(200);
});

test("a API não alcança os nomes nem os e-mails", async () => {
  await pedir("criar", ze);
  const eu = randomUUID();
  for (const sql of [
    "select * from public.usuarios",
    "select * from public.tentativas_de_login",
    "select public.tentar_login('ze.silva')",
    "select public.reservar_usuario('a', 'b')",
  ])
    await expect(banco.como(eu, sql)).rejects.toThrow(/permission denied/);
});
