# Testes locais

Pré-requisitos: Node.js 24, Docker e Docker Compose. Na raiz do repositório:

```sh
npm ci
npm --prefix api ci
npm --prefix web ci
npm run build
npm --prefix api test
npm --prefix web test

docker compose up -d --build --wait
npx playwright install chromium
npm run test:browser
```

Os testes de navegador usam contas fictícias no emulador do Firebase.

## Imagem de entrega e restauração

```sh
docker compose up -d --build --wait entrega
node infra/testar-entrega.mjs
node infra/testar-restauracao.mjs
```

O serviço `entrega` usa a imagem Docker do Render com dependências locais e atende na porta 3001. O teste de restauração aplica a migração real a um PostgreSQL descartável e confere dados restaurados. Para encerrar a pilha, use `docker compose --profile validacao down`.

## Contribuir

Abra um pull request a partir de uma branch própria. Descreva a mudança e as verificações executadas. A branch `main` reúne as entregas integradas e os workflows do GitHub executam as verificações em Linux.
