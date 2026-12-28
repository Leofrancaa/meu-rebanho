// Neon Function "fotos": entrega endereços temporários para o app enviar, baixar
// e apagar fotos direto no armazenamento, que é privado.
import { createHash, createHmac } from "node:crypto";

const METODOS = { enviar: "PUT", baixar: "GET", apagar: "DELETE" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_BYTES = 3_000_000;
const env = process.env;

const hmac = (chave, texto) => createHmac("sha256", chave).update(texto).digest();
const json = (corpo, status = 200) => Response.json(corpo, { status, headers: { "cache-control": "no-store" } });

/** Assinatura AWS V4 na própria URL. O tamanho do envio entra na conta e não pode mudar. */
function assinar(metodo, caminho, bytes) {
  const base = new URL(env.AWS_ENDPOINT_URL_S3);
  const quando = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const escopo = `${quando.slice(0, 8)}/${env.AWS_REGION}/s3/aws4_request`;
  const cabecalhos = { ...(bytes && { "content-length": bytes }), host: base.host };
  const nomes = Object.keys(cabecalhos).join(";");
  const busca = Object.entries({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${env.AWS_ACCESS_KEY_ID}/${escopo}`,
    "X-Amz-Date": quando,
    "X-Amz-Expires": "900",
    ...(env.AWS_SESSION_TOKEN && { "X-Amz-Security-Token": env.AWS_SESSION_TOKEN }),
    "X-Amz-SignedHeaders": nomes,
  })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  const linhas = Object.entries(cabecalhos).map(([k, v]) => `${k}:${v}\n`).join("");
  const pedido = [metodo, caminho, busca, linhas, nomes, "UNSIGNED-PAYLOAD"].join("\n");
  const resumo = createHash("sha256").update(pedido).digest("hex");
  const chave = escopo.split("/").reduce(hmac, `AWS4${env.AWS_SECRET_ACCESS_KEY}`);
  const assinatura = hmac(chave, ["AWS4-HMAC-SHA256", quando, escopo, resumo].join("\n")).toString("hex");
  return `${base.origin}${caminho}?${busca}&X-Amz-Signature=${assinatura}`;
}

const funcao = {
  async fetch(pedido) {
    if (pedido.method !== "POST") return json({ erro: "Método inválido." }, 405);
    const { operacao, itens } = await pedido.json().catch(() => ({}));
    const metodo = Object.hasOwn(METODOS, operacao ?? "") && METODOS[operacao];
    const validos =
      Array.isArray(itens) &&
      itens.length <= 200 &&
      itens.every(
        (i) =>
          UUID.test(i?.id) &&
          ["grande", "mini"].includes(i.tamanho) &&
          (operacao !== "enviar" || (Number.isInteger(i.bytes) && i.bytes > 0 && i.bytes <= MAX_BYTES))
      );
    if (!metodo || !validos) return json({ erro: "Pedido inválido." }, 400);

    // Quem confere o login e diz qual é a fazenda é o banco.
    const r = await fetch(`${env.DATA_API_URL}/rpc/minha_fazenda`, {
      method: "POST",
      headers: { authorization: pedido.headers.get("authorization") ?? "", "content-type": "application/json" },
      body: "{}",
    });
    if (r.status >= 500) return json({ erro: "Banco indisponível." }, 503);
    const fazenda = r.ok ? await r.json() : null;
    if (!fazenda?.id) return json({ erro: "Acesso negado." }, r.ok ? 403 : 401);

    return json({
      urls: itens.map((i) =>
        assinar(metodo, `/fotos/${fazenda.id}/${i.id}/${i.tamanho}.jpg`, operacao === "enviar" ? i.bytes : 0)
      ),
    });
  },
};
export default funcao;
