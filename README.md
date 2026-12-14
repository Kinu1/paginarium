# Paginarium

Diário de leitura em português para organizar livros pelas capas. Cada pessoa tem uma estante privada, acessível no computador e no celular. Uma releitura guarda datas, formato, nota e resenha próprios e conta uma única vez no total de obras do ano.

[Abrir o Paginarium](https://paginarium-kinu1.web.app). Explore a estante de demonstração ou entre para buscar edições e salvar suas leituras em uma conta privada.

![Demonstração do Paginarium. Busca de uma edição, inclusão na estante e avaliação com quatro luas e meia.](docs/demonstracao.gif)

A demonstração usa livros, autorias e resenhas fictícios. As ilustrações das capas vêm do acervo aberto do Cleveland Museum of Art. [Créditos das capas](web/public/capas/creditos.txt) · [Estante no celular](docs/estante-mobile.png)

## Executar com Docker

Com Docker Desktop ou Docker Engine e Compose instalados, execute na raiz do repositório:

```sh
docker compose up -d --build --wait
```

Abra [o Paginarium local](http://localhost:5173). A primeira tela contém a estante de demonstração. Use **Entrar na minha conta** para criar uma conta de teste ou simular a entrada com Google. O emulador oficial permite experimentar o fluxo sem cadastrar serviços na nuvem. Links locais de verificação e recuperação por e-mail aparecem em `docker compose logs auth`.

O navegador acessa o site e a API pela porta 5173. O proxy do Vite encaminha `/api` ao NestJS pela rede interna do Compose. O PostgreSQL também fica nessa rede. A porta 9099 do emulador fica acessível apenas em loopback para testes. O serviço `migracao` prepara o banco local com uma credencial separada da usada pela API. Os volumes guardam livros e contas entre inicializações. Para encerrar, use `docker compose down`. Para desenvolver com atualização dos fontes, use `docker compose watch`.

## O que dá para fazer

O visual **Diário lunar** usa capas em destaque, papel marfim e detalhes em azul-noite. O controle **Sons** ativa os efeitos de navegação e a confirmação de salvamento. As animações acompanham a preferência de movimento reduzido do aparelho.

- Buscar por título, autor ou ISBN na Open Library, consultar ISBNs também na BrasilAPI e cadastrar manualmente uma edição com capa opcional. A consulta adicional ao Google Books é opcional. [Configuração e regras do catálogo](docs/catalogo.md)
- Organizar por status e tags, montar a lista do ano e registrar os dias em que realmente houve leitura.
- Editar título, autoria e capa pela ficha, calcular o progresso pela página atual e pelo total ou informar o percentual do e-book ou audiobook. Leituras abandonadas podem ser retomadas.
- Escrever resenhas com rascunho, avaliar em passos de 0,25 lua, favoritar e iniciar releituras. Uma conclusão antiga pode registrar apenas mês e ano.
- Explorar o histórico por período, formato, tags, nota e favoritos. No calendário, cada dia de atividade mostra os livros lidos.
- Preencher bingo, desafios de A a Z e arco-íris, escolher favoritos mensais e comparar as capas nas rodadas do favorito anual.
- Sortear uma competição com 22 livros da estante e votar nas capas até escolher um campeão.
- Criar desafios nos cinco formatos, publicar suas regras e copiar modelos da comunidade. Cada pessoa preenche a própria cópia com os livros da sua estante.

## Como as partes se conectam

O frontend React, Vite e TypeScript usa Tailwind CSS e componentes shadcn/ui. A API NestJS integra a autenticação do Firebase e emite a sessão da conta em cookie `HttpOnly`. O NestJS é o ponto de acesso aos dados privados do diário e usa Prisma para persistir os registros no PostgreSQL. Alterações simultâneas usam controle de revisão. Os dados fictícios da demonstração ficam no navegador.

| Pasta | Responsabilidade |
| --- | --- |
| `api/src/modules/` | Rotas, regras e persistência agrupadas por biblioteca, catálogo, competição e comunidade. |
| `api/src/platform/` | Integração com Firebase, acesso ao banco e recursos usados pelas rotas. |
| `web/src/app/` | Sessão, navegação e composição dos adaptadores. |
| `web/src/features/` | Telas e regras da conta, do catálogo, da estante, do diário e dos desafios. |
| `web/src/journal/` | Contrato do diário e adaptadores para a API e a demonstração local. |
| `shared/` | Tipos dos dados trocados entre a interface e a API. |

Comece pela funcionalidade que precisa mudar. Na API, as rotas validam a entrada e chamam os serviços da aplicação. Os serviços dependem de contratos de persistência e o NestJS conecta esses contratos aos repositórios Prisma. Na interface, a composição escolhe entre os adaptadores da API e da demonstração. Regras como o cálculo de progresso e a invalidação de votos podem ser testadas diretamente. Os testes com PostgreSQL cobrem operações que dependem de transações, como excluir um livro e remover seus vínculos.

## Verificações

Com Node.js 24 e a pilha Docker em execução:

```sh
npm ci
npm --prefix api ci
npm --prefix web ci
npm run build
npm --prefix api test
npm --prefix web test
npx playwright install chromium
npm run test:browser
docker compose up -d --build --wait entrega
node infra/testar-entrega.mjs
node infra/testar-restauracao.mjs
```

Os testes de navegador usam contas fictícias no emulador. Na porta 3001, o serviço `entrega` testa a mesma imagem Docker do Render com as dependências locais. O teste de restauração aplica a migração real em um PostgreSQL descartável, restaura duas fichas e confere seus dados. Use `docker compose --profile validacao down` para encerrar os serviços de verificação. Os workflows do GitHub repetem essas verificações em Linux.

## Beta e hospedagem

O beta usa Firebase Authentication no Spark, Neon Free para o PostgreSQL e Render Free para servir o site e a API na mesma origem. A execução local usa Docker e o emulador do Firebase. O roteiro de validação orienta o teste com dez livros e registra dificuldades com edições e capas. [Publicação do beta](docs/hospedagem.md) · [Roteiro com leitores](docs/beta.md)

## Fluxo de contribuição

A `main` reúne as entregas integradas. Cada mudança tem branch própria e entra por pull request. Commits e PRs são escritos em português do Brasil, com o escopo da mudança e as verificações realizadas.
