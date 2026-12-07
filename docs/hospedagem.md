# Publicação do beta

O serviço no Render entrega a interface e a API `/api` na mesma origem HTTPS. O PostgreSQL continua no Neon Free e as contas continuam no Firebase Authentication. O emulador do Firebase e o banco do Compose ficam restritos ao desenvolvimento.

## Homologar o serviço novo

1. Crie uma branch isolada do Neon e use contas de teste em um projeto Firebase separado para homologação. Uma branch somente de esquema com dados fictícios evita copiar diários reais. Se o teste exigir uma cópia real, limite o acesso à branch, valide a restauração e defina quando a cópia será removida.
2. Aplique as migrações e prepare a role de execução na branch isolada seguindo a seção abaixo.
3. No Render, use `render.yaml` para criar o serviço candidato `paginarium-beta` com o plano Free. Mantenha `paginarium-api` ativo enquanto o site antigo ainda depender dele. Os dois serviços compartilham a cota gratuita de horas do workspace. Use a URL HTTPS que o painel atribuir ao candidato para preencher `APP_ORIGIN`, sem barra final.
4. No Firebase de homologação, habilite e-mail/senha e Google, configure o e-mail de suporte e autorize o hostname do candidato. Nos modelos de verificação e recuperação configure a URL de ação `${APP_ORIGIN}/conta/acao`. Configure um cliente OAuth Web do Google aceito pelo provedor Google no Firebase, com redirecionamento `${APP_ORIGIN}/api/auth/google/callback`.
5. No Render, defina `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SESSION_KEY` e o `DATABASE_URL` com pool da role de execução. Gere `AUTH_SESSION_KEY` como 32 bytes aleatórios em base64, por exemplo com `openssl rand -base64 32`, e guarde diretamente no painel protegido. Trocar essa chave encerra as sessões existentes.
6. Abra o site e confira `/api/health` no mesmo endereço. Teste cadastro, verificação de e-mail, recuperação, login Google, logout e o isolamento de duas estantes em aparelhos diferentes. Meça o tempo após inatividade e confira as cotas nos painéis.

## Publicação automática da homologação

O workflow **CI/CD** roda as verificações da API, da interface e do Docker nos PRs e na `main`. Uma atualização da `main` com as três verificações aprovadas dispara o deploy desse commit no serviço `paginarium-beta`. O job aguarda o cabeçalho `X-Paginarium-Revision` em `/api/health` para confirmar a versão publicada.

O ambiente `homologacao` no GitHub Actions permite deploys da `main` e guarda o secret `RENDER_DEPLOY_HOOK`. Use o hook do serviço candidato, disponível em **Settings → Deploy → Deploy Hook** no Render. O Render fica com o auto-deploy nativo desligado para evitar builds duplicados.

Quando uma mudança exigir migrações, aplique-as na base de homologação antes de integrá-la à `main`. Use o procedimento de migração abaixo com a credencial administrativa. O job de publicação recebe apenas o hook do Render.

Para pausar novas publicações durante um rollback, defina a variável de repositório `HOMOLOGACAO_AUTOMATICA=false`, aguarde o encerramento de um deploy em andamento e selecione no Render um deploy anterior do próprio `paginarium-beta`. Confira qual revisão está ativa antes de reativar o fluxo. A publicação no Firebase Hosting continua sendo uma etapa da transição de endereço.

Para o corte, faça o backup do banco atual e valide a restauração. Aplique as migrações aditivas ao banco real, aponte o candidato à role de execução da base real e mantenha o mesmo projeto Firebase de produção para preservar os UIDs. Configure também nesse projeto as origens, callbacks e URLs de ação do novo site. Valide os fluxos com a compilação do commit escolhido e publique a página de transição no Firebase Hosting somente após verificar a origem de destino. Preserve o serviço anterior durante a janela de rollback. Se precisar voltar, restaure a rota anterior no Hosting e a configuração de URLs de ação no Firebase. Mantenha as migrações aditivas aplicadas.

## Transferir os rascunhos do endereço antigo

Guarde o build exato que está publicado no Firebase Hosting e a configuração anterior. A fase de transição adiciona a página de exportação a esse build e mantém a estante antiga acessível. Rode na raiz do repositório, passando a origem atribuída pelo Render e o diretório do build antigo.

```powershell
$origem = 'https://<hostname-do-Render>'
$config = node infra/preparar-hosting-legado.mjs transicao $origem '<build-antigo>'
npx firebase deploy --only hosting --project paginarium-kinu1 --config $config
```

No novo site, entre com uma conta verificada e abra **Sua conta → Exportar do endereço anterior** no navegador que contém os rascunhos. Identifique a conta, baixe o arquivo, volte à tela de conta e use **Importar arquivo de rascunhos**. Abra a ficha para revisar o texto importado. Confira que a mesma conta importa o arquivo e que uma segunda conta recebe uma recusa.

Depois da validação, prepare o redirecionamento temporário da origem antiga. A página de exportação continua acessível durante a transição.

```powershell
$config = node infra/preparar-hosting-legado.mjs redirecionamento $origem
npx firebase deploy --only hosting --project paginarium-kinu1 --config $config
```

## Controles de autenticação

O NestJS usa respostas públicas uniformes para aceitar cadastro e recuperação e limita tentativas por ação e conta. O tempo de cadastro ainda pode variar, porque o Firebase envia uma confirmação ao criar uma conta. Os limites da API vivem no processo do Render Free e reiniciam com ele. O limite por endereço pode agrupar leitores quando o proxy usa o mesmo endereço de origem para várias requisições. As cotas do Firebase também se aplicam.

## Migrar e preparar as permissões

No Render Free, rode a migração fora do serviço de execução. Use a role que possui o esquema existente e a conexão direta do Neon, sem `-pooler` no hostname. Para o CLI Prisma use `sslmode=require&sslaccept=strict`. Guarde a URL como `MIGRATION_DATABASE_URL` em um arquivo protegido e ignorado pelo Git, como `api/.env.migration.local`, e rode os comandos dentro de `api/` com Node.js 24.

```sh
npm ci
node --env-file=.env.migration.local --run migrate
```

Com o cliente PostgreSQL 17 ou superior, use o hostname direto, a role proprietária e TLS com verificação de identidade. Os comandos abaixo são para PowerShell na raiz do repositório. `-W` solicita a senha em um prompt.

```powershell
$env:PGHOST = '<host-direto-do-Neon>'
$env:PGUSER = '<role-proprietaria-das-migracoes>'
$env:PGDATABASE = '<banco-do-Paginarium>'
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = 'system'
psql -X -W -v ON_ERROR_STOP=1 -f infra/postgres-runtime.sql
```

Na primeira configuração da role, ou ao rotacionar sua senha, abra `psql -X -W` com os mesmos parâmetros e execute `\password paginarium_runtime`. Use uma senha distinta e proteja-a como credencial da API. O script concede os acessos necessários nas tabelas da aplicação e remove acesso ao histórico de migrações. Execute o script novamente após uma migração que crie tabelas e revise nele os privilégios das novas tabelas.

No Render, use a conexão com pool como `DATABASE_URL`, com usuário `paginarium_runtime` e `sslmode=verify-full`. Mantenha `MIGRATION_DATABASE_URL` no ambiente administrativo. Confira no Neon que a Data API não está habilitada para o banco do aplicativo. A restrição de IP do Neon exige plano compatível. A configuração Free mantém acesso PostgreSQL por credencial e TLS.

## Backup e restauração

Com o mesmo cliente e a conexão direta do Neon, grave o backup em um diretório privado fora do repositório. A exportação inclui as tabelas do diário. Sessões são transitórias e devem ser recriadas após a restauração.

```powershell
pg_dump -W --format=custom --no-owner --no-acl --exclude-table-data='public."AuthSession"' --file='<diretorio-privado>/paginarium.dump'
```

Prepare um banco isolado e vazio. Confira `PGHOST`, `PGUSER` e `PGDATABASE` para apontarem ao destino de teste antes de restaurar.

```powershell
pg_restore -W --dbname=$env:PGDATABASE --exit-on-error --single-transaction --no-owner --no-acl '<diretorio-privado>/paginarium.dump'
```

Rode o script de permissões depois da restauração. Confira contagens e os vínculos entre livros, fichas, resenhas, capas e desafios antes de usar o backup. O teste local `node infra/testar-restauracao.mjs` exercita este fluxo com dados fictícios.

### Espaço ocupado pelas capas

As capas enviadas ocupam até 150 KiB por livro e ficam na tabela privada `BookCover`. Para acompanhar o consumo durante o beta, confira o armazenamento total no painel do Neon e execute a consulta de leitura abaixo. Ela informa a quantidade de capas, os bytes de imagens e o espaço total da tabela, incluindo índices e armazenamento auxiliar.

```sql
SELECT count(*) AS capas,
       pg_size_pretty(coalesce(sum(octet_length(bytes)), 0)::bigint) AS imagens,
       pg_size_pretty(pg_total_relation_size('"BookCover"')) AS espaco_total
FROM "BookCover";
```

[Planos do Firebase](https://firebase.google.com/pricing) · [Roles no Neon](https://neon.com/docs/manage/roles) · [Conexão segura com Neon](https://neon.com/docs/connect/connect-securely) · [Limites do Render Free](https://render.com/docs/free)
