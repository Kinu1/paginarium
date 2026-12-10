# Fontes do catálogo

A busca da estante consulta a Open Library e prioriza edições em português nas pesquisas por texto. Para ISBNs brasileiros válidos, consulta também a BrasilAPI, limitada aos provedores CBL e Mercado Editorial. A BrasilAPI atende os grupos brasileiros 65 e 85, em ISBN-10 ou ISBN-13. A Open Library só apresenta edições cujos ISBNs correspondem ao informado. As buscas acontecem em paralelo e uma falha em uma fonte permite usar as demais. [Validação de ISBN da BrasilAPI](https://github.com/BrasilAPI/BrasilAPI/blob/main/services/isbn/tools.js)

O grupo opcional Google Books serve para consultar títulos e abrir a página do volume. A ordem dos resultados é a da API. Nas buscas por texto, consultamos primeiro volumes em português e repetimos sem o filtro de idioma se a consulta não encontrar títulos. A busca por ISBN independe de idioma. A estante aceita uma edição da Open Library, da BrasilAPI ou o cadastro manual. O formulário aberto a partir do Google começa vazio.

## Configuração

- A Open Library funciona sem chave. Configure `OPEN_LIBRARY_CONTACT` no ambiente da API com um e-mail público de contato. A API limita as chamadas a uma a cada 1,1 segundo por instância e reaproveita buscas e consultas às edições em andamento.
- Defina `GOOGLE_BOOKS_API_KEY` somente na API se quiser habilitar o Google Books. No Compose, exporte a variável no shell antes de iniciar o serviço. Restrinja a chave à Books API no Google Cloud e configure as cotas para o beta. A aplicação pode começar sem essa variável. Mantenha o beta gratuito enquanto utilizar essa integração. Cobrar pelo uso do aplicativo depende de acordo separado ou permissão escrita do Google. [Termos do Google Books](https://developers.google.com/books/terms)
- O Google recebe o texto consultado ou o ISBN. Resenhas, progresso, dados de conta e listas privadas permanecem no Paginarium. A aplicação aplica atribuição e link por volume. Não mantém cópias permanentes de resultados Google. O cache da fonte respeita os cabeçalhos HTTP e fica desabilitado na ausência de validade explícita. Titulares de direitos podem solicitar a remoção de material pelo [contato do repositório](https://github.com/Kinu1/paginarium/issues). [Termos gerais das APIs](https://developers.google.com/terms) · [Diretrizes de atribuição](https://developers.google.com/books/branding)

## Rotas autenticadas

`GET /api/catalog/search?q=...` retorna grupos com `source`, `status` e `books`. Um grupo que falhou recebe `unavailable`; se todas as fontes falharem, a resposta é HTTP 503. A ausência de correspondências nas fontes disponíveis resulta em HTTP 200. `GET /api/catalog/sources` informa se o Google está habilitado. A rota original `GET /api/catalog?q=...` e a consulta de edições da Open Library permanecem disponíveis para clientes anteriores.

O cadastro usa a identidade da obra Open Library, o ISBN completo na BrasilAPI ou o título e a autoria digitados no cadastro manual. As chaves antigas continuam válidas e os registros existentes mantêm sua revisão, resenhas e histórico.
