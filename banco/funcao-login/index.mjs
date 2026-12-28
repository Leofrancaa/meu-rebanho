// Neon Function "login": entrar, criar conta e trocar a senha usando nome de usuário.
// O Neon Auth só aceita e-mail, então ela acha o e-mail do nome e repassa o pedido.
// O e-mail nunca volta para o navegador.
const env = process.env;

const ERROS = {
  INVALID_EMAIL_OR_PASSWORD: "Usuário ou senha errados.",
  USER_ALREADY_EXISTS: "Já existe uma conta com este e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com este e-mail.",
  INVALID_EMAIL: "Este e-mail não parece certo.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha é longa demais.",
  INVALID_TOKEN: "Este link já foi usado ou venceu. Peça outro.",
};
const MUITAS = "Muitas tentativas. Espere 15 minutos ou troque a senha em \"Esqueci a senha\".";

const json = (corpo, status = 200, cookies = []) => {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const c of cookies) headers.append("set-cookie", c);
  return Response.json(corpo, { status, headers });
};
const recusar = (erro, status = 400) => json({ erro }, status);

/** Mesmo endereço HTTP que o driver @neondatabase/serverless usa; assim não há dependência. */
async function sql(query, ...params) {
  const host = new URL(env.DATABASE_URL).hostname.replace(/^[^.]+\./, "api.");
  const r = await fetch(`https://${host}/sql`, {
    method: "POST",
    headers: { "Neon-Connection-String": env.DATABASE_URL, "content-type": "application/json" },
    body: JSON.stringify({ query, params }),
  });
  if (!r.ok) throw new Error(`Banco respondeu ${r.status}`);
  return (await r.json()).rows[0];
}

async function autenticar(pedido, caminho, corpo) {
  const headers = { "content-type": "application/json" };
  for (const nome of ["origin", "user-agent", "x-forwarded-for"]) {
    const valor = pedido.headers.get(nome);
    if (valor) headers[nome] = valor;
  }
  const r = await fetch(`${env.NEON_AUTH_BASE_URL}/${caminho}`, {
    method: "POST",
    headers,
    body: JSON.stringify(corpo),
  });
  if (r.status >= 500) throw new Error(`Login respondeu ${r.status}`);
  const { code } = r.ok ? {} : await r.json().catch(() => ({}));
  const erro =
    r.status === 429
      ? "Muitas tentativas. Espere um minuto e tente de novo."
      : (ERROS[code] ?? "Não foi possível concluir. Tente de novo.");
  return { ok: r.ok, status: r.status, erro, cookies: r.headers.getSetCookie() };
}

const OPERACOES = {
  async entrar(pedido, { usuario, senha }) {
    const { r } = await sql("select public.tentar_login($1) as r", usuario);
    if (r.bloqueado) return recusar(MUITAS, 429);
    // Nome que não existe também passa pelo Neon Auth, para a demora não entregar isso.
    const email = r.email ?? "ninguem@example.com";
    const a = await autenticar(pedido, "sign-in/email", { email, password: senha });
    if (!a.ok) return recusar(a.erro, a.status);
    if (!r.email) return recusar(ERROS.INVALID_EMAIL_OR_PASSWORD, 401);
    await sql("delete from public.tentativas_de_login where usuario = $1", usuario);
    return json({ usuario }, 200, a.cookies);
  },

  async criar(pedido, { usuario, email, senha }) {
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario))
      return recusar("O nome de usuário precisa ter de 3 a 30 letras ou números, sem espaço.");
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return recusar(ERROS.INVALID_EMAIL);
    if (senha.length < 8) return recusar(ERROS.PASSWORD_TOO_SHORT);
    const { r } = await sql("select public.reservar_usuario($1, $2) as r", usuario, email);
    if (r === "usuario") return recusar("Este nome de usuário já tem dono. Escolha outro.", 409);
    if (r === "email") return recusar(ERROS.USER_ALREADY_EXISTS, 409);
    const a = await autenticar(pedido, "sign-up/email", { name: usuario, email, password: senha });
    if (!a.ok) {
      // Só desfaz a reserva deste pedido; a repetida pode ser de uma conta que já existe.
      if (r === "novo")
        await sql("delete from public.usuarios where usuario = $1 and email = $2", usuario, email);
      return recusar(a.erro, a.status);
    }
    return json({ usuario }, 200, a.cookies);
  },

  /** Devolve o nome de usuário, para quem também esqueceu dele. */
  async trocarSenha(pedido, { token, senha }) {
    const dono = await sql(
      `select u.usuario from neon_auth.verification v
        join neon_auth."user" c on c.id::text = v.value
        join public.usuarios u on u.email = lower(c.email)
        where v.identifier = $1`,
      `reset-password:${token}`
    );
    const a = await autenticar(pedido, "reset-password", { token, newPassword: senha });
    if (!a.ok) return recusar(a.erro, a.status);
    if (dono) await sql("delete from public.tentativas_de_login where usuario = $1", dono.usuario);
    return json({ usuario: dono?.usuario ?? null });
  },
};

const funcao = {
  async fetch(pedido) {
    if (pedido.method !== "POST") return recusar("Método inválido.", 405);
    const corpo = await pedido.json().catch(() => null);
    const operacao = Object.hasOwn(OPERACOES, corpo?.operacao ?? "") && OPERACOES[corpo.operacao];
    const texto = (v) => (typeof v === "string" ? v : "");
    if (!operacao) return recusar("Pedido inválido.");
    try {
      return await operacao(pedido, {
        usuario: texto(corpo.usuario).slice(0, 100),
        email: texto(corpo.email).trim().toLowerCase(),
        senha: texto(corpo.senha),
        token: texto(corpo.token),
      });
    } catch (erro) {
      console.error(erro);
      return recusar("Serviço indisponível.", 503);
    }
  },
};
export default funcao;
