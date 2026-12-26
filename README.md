# Meu Rebanho

App de entrada e saída de gado, com foto, número e peso de cada animal. Next.js, TypeScript e Tailwind. É um PWA: instala no celular e funciona sem internet.

## Rodar

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:3000
npm run build      # gera o site em out/, com o service worker
npm start          # serve a pasta out/ para testar o PWA
npm run lint
npm run typecheck
```

O service worker só é ativado na versão de produção (`npm run build`).

## Publicar na Netlify

O `netlify.toml` já traz comando, pasta e cabeçalhos. Conecte o repositório na Netlify e publique, sem configurar nada na tela.

## Onde ficam os dados

Hoje, no próprio aparelho (IndexedDB). Cada celular tem os seus dados, e limpar os dados do navegador apaga tudo. A cópia de segurança fica em Ajustes.

## Ligar um banco de dados

As telas só conhecem a interface `Repositorio`:

1. Crie `src/lib/dados/<banco>.ts` com uma classe que implementa `src/lib/dados/repositorio.ts`.
2. Troque a implementação em `src/lib/dados/index.ts`.

Os tipos em `src/lib/tipos.ts` já correspondem às tabelas: `animais`, `pesagens`, `movimentos` e as fotos (use um serviço de arquivos e devolva a URL em `urlDaFoto`). Peso atual, ganho diário e situação do animal são calculados a partir de pesagens e movimentos, então não precisam de coluna.

Repita no banco as regras que hoje estão em `indexeddb.ts`:

- o número é único entre os animais que estão na fazenda;
- cada animal tem no máximo uma saída, com data igual ou posterior à entrada;
- a saída em lote é uma transação só.

Antes de publicar com um banco, inclua login e restrinja o acesso por fazenda. Hoje o app não tem login, porque os dados não saem do aparelho. O uso sem internet também precisará de uma fila de sincronização.

## Sair do modo estático

Para usar rotas de API ou Server Actions:

1. remova `output: "export"` do `next.config.ts`;
2. no `netlify.toml`, remova `NETLIFY_NEXT_PLUGIN_SKIP` e troque `publish` por `.next`;
3. adapte `scripts/gerar-sw.mjs`, que hoje lê a pasta `out/`.
