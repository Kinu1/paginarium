# Paginarium

Diário de leitura em português para organizar livros pelas capas, acompanhar o progresso e guardar resenhas. A estante é privada para quem entra com uma conta e funciona no computador e no celular.

[Conhecer o Paginarium](https://paginarium-beta.onrender.com/) · [Explorar a demonstração](https://paginarium-beta.onrender.com/app?modo=demo) · [Ver a estante no celular](docs/estante-mobile.png)

![Demonstração gravada no Paginarium publicado: estante, histórico, calendário e desafios.](docs/demo-paginarium-ao-vivo.gif)

## O que dá para fazer

- **Organizar a estante:** buscar livros por título, autor ou ISBN, cadastrar edições manualmente e organizar a coleção por status e tags.
- **Registrar leituras e releituras:** acompanhar o progresso em páginas ou percentual, marcar os dias no calendário e guardar notas em luas e resenhas separadas para cada leitura.
- **Participar de desafios literários:** completar o bingo, organizar leituras de A a Z e preencher o arco-íris com capas. Na conta, montar uma competição com um livro por mês, definir os vencedores dos duelos e escolher o campeão entre três finalistas; competições anteriores de 22 livros continuam acessíveis.
- **Revisitar o ano:** filtrar o histórico, escolher favoritos e personalizar o bingo anual sem perder o progresso. Também é possível copiar modelos de desafios da comunidade.

A demonstração dispensa login, usa livros fictícios e salva as alterações no navegador. Na conta, a busca consulta a Open Library e, para ISBNs brasileiros, também a BrasilAPI. A consulta ao Google Books é opcional. [Saiba como funciona a busca](docs/catalogo.md).

## Executar localmente

Com Docker e Docker Compose instalados, execute na raiz do repositório:

```sh
docker compose up -d --build --wait
```

Abra [localhost:5173](http://localhost:5173) para ver a apresentação. Escolha **Explorar demonstração** para usar a estante de exemplo ou **Criar conta** para abrir o cadastro sem sair da apresentação. A estante privada abre depois que você entrar na conta. O aplicativo também pode ser acessado diretamente em [/app](http://localhost:5173/app). A autenticação local usa o emulador do Firebase, sem credenciais de nuvem. Para encerrar sem apagar os dados, execute `docker compose down`.

## Tecnologia e testes

A interface usa React, TypeScript e Vite. A API NestJS usa Firebase Authentication para identificar a conta e Prisma para persistir os dados em PostgreSQL. Os testes cobrem regras da API, fluxos no navegador com Playwright e restauração do banco.

[Executar os testes](docs/testes.md) · [Hospedagem e operação](docs/hospedagem.md) · [Créditos das capas](web/public/capas/creditos.txt)
