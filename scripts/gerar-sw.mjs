// Roda depois do `next build`: lista tudo o que foi gerado em `out/` e escreve
// um service worker que guarda o app inteiro no aparelho (uso sem internet).
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const SAIDA = "out";
const hash = createHash("sha256");
const urls = [];

// A Netlify pode alterar o HTML depois do build. Com o número da publicação na
// conta, cada publicação renova a cópia guardada no aparelho.
hash.update(process.env.DEPLOY_ID ?? "");

const itens = await readdir(SAIDA, { recursive: true, withFileTypes: true });
const arquivos = itens
  .filter((i) => i.isFile())
  .map((i) => join(i.parentPath, i.name))
  .sort();

for (const arquivo of arquivos) {
  const rota = "/" + relative(SAIDA, arquivo).split(sep).join("/");
  if (rota === "/sw.js" || rota.endsWith(".map") || rota.startsWith("/404")) continue;
  hash.update(rota).update(await readFile(arquivo));
  urls.push(rota.replace(/index\.html$/, ""));
}

const versao = hash.digest("hex").slice(0, 12);

await writeFile(
  join(SAIDA, "sw.js"),
  `const CACHE = "meu-rebanho-${versao}";
const ARQUIVOS = ${JSON.stringify(urls)};

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" })))
    )
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((n) => n.startsWith("meu-rebanho-") && n !== CACHE)
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "ATUALIZAR") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // O Next faz HEAD nas páginas antes de navegar, então ele também é atendido aqui.
  if (!["GET", "HEAD"].includes(request.method) || url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;

  let rota = url.pathname;
  const navegando = request.mode === "navigate";
  if (navegando && !rota.endsWith("/") && !rota.includes(".")) rota += "/";

  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const guardado = await cache.match(rota, { ignoreVary: true });
      if (guardado) return guardado;
      try {
        return await fetch(request);
      } catch (erro) {
        const inicio = navegando && (await cache.match("/", { ignoreVary: true }));
        if (inicio) return inicio;
        throw erro;
      }
    })()
  );
});
`
);
console.log(`sw.js gerado: versão ${versao}, ${urls.length} arquivos disponíveis sem internet`);
