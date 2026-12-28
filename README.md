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
npm test             # banco em memória e celulares simulados
```

O service worker só é ativado na versão de produção (`npm run build`).

## Publicar na Netlify

O `netlify.toml` já traz comando, pasta e cabeçalhos. Conecte o repositório na Netlify e publique, sem configurar nada na tela.

## Onde ficam os dados

As telas leem e gravam sempre no aparelho (IndexedDB), com ou sem internet. O app só abre depois de entrar com nome de usuário e senha, e guarda também uma cópia no Neon, dividida com os outros aparelhos da fazenda. Quem já entrou continua usando sem internet. O que foi cadastrado antes de o app pedir conta vai junto no primeiro login.

Os animais de exemplo aparecem no primeiro uso e nunca vão para a nuvem. "Apagar exemplos" vale para o aparelho em que foi tocado.

| Peça | Arquivo |
| --- | --- |
| Contrato das telas | `src/lib/dados/repositorio.ts` |
| Dados no aparelho e fila de envio | `src/lib/dados/indexeddb.ts` |
| Envio e recebimento | `src/lib/dados/sincronizador.ts` |
| Login, banco e fotos no Neon | `src/lib/dados/nuvem.ts` |
| Tabelas, regras e permissões | `banco/esquema.sql` |
| Nomes de usuário | `banco/login.sql` e `banco/funcao-login/index.mjs` |
| Endereços temporários das fotos | `banco/funcao-fotos/index.mjs` |

Quando dois aparelhos mexem na mesma coisa sem internet:

- exclusão ganha de edição;
- entre duas edições do mesmo animal, vale a mais recente;
- vale a primeira saída que chegar à nuvem;
- dois animais com o mesmo número são aceitos, e a tela inicial avisa para corrigir.

## O projeto no Neon

Projeto `meu-rebanho`, em `us-east-1`, com Neon Auth (e-mail e senha), Data API, bucket privado `fotos` e as funções `fotos` e `login`. O Neon Auth só conhece e-mail, usado aqui apenas para recuperar a conta; a função `login` acha o e-mail do nome de usuário e faz o login por ele. O navegador chama `/api/...` no próprio site e o `netlify.toml` repassa para o Neon. Não há segredo no código: as tabelas são fechadas e só as funções de `banco/esquema.sql` respondem, depois de conferir quem é a pessoa.

Mudanças no banco precisam ser aplicadas no Neon e copiadas para `esquema.sql` ou `login.sql`, que os testes usam.

Para publicar a função de login: `neon functions deploy login --src banco/funcao-login/index.mjs`. A de fotos: `neon functions deploy fotos --src banco/funcao-fotos/index.mjs --config-var DATA_API_URL=<endereço da Data API>`.

Se o domínio do site mudar, inclua o novo em Neon Auth, nos domínios confiáveis.

Para testar o login na sua máquina, use `netlify dev`, que aplica os repasses do `netlify.toml`. O `npm run dev` abre o app sem a nuvem.

## Sair do modo estático

Para usar rotas de API ou Server Actions:

1. remova `output: "export"` do `next.config.ts`;
2. no `netlify.toml`, remova `NETLIFY_NEXT_PLUGIN_SKIP` e troque `publish` por `.next`;
3. adapte `scripts/gerar-sw.mjs`, que hoje lê a pasta `out/`.
