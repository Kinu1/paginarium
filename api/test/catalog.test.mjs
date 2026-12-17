import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { CatalogReader } from "../dist/modules/catalog/catalog-reader.js";
import { CatalogSearch } from "../dist/modules/catalog/catalog-search.js";
import {
  GoogleBooksCatalog,
  BrasilCatalog,
} from "../dist/modules/catalog/external-catalogs.js";
import {
  OpenLibraryCatalog,
  searchResults,
} from "../dist/modules/catalog/open-library.catalog.js";
import { isbn13 } from "../dist/modules/catalog/isbn.js";
import { createBook } from "../dist/modules/library/library.schema.js";
import { identityOf } from "../dist/modules/library/reading-policy.js";

const brazilian = "9786581238117";
const isbn = "9780141439518";
const volume = (id, title) => ({
  id,
  volumeInfo: {
    title,
    authors: ["Pessoa autora"],
    imageLinks: { thumbnail: "http://books.google.com/books/content?id=" + id },
    industryIdentifiers: [{ type: "ISBN_13", identifier: isbn }],
  },
});

test("valida ISBN e preserva as identidades atuais da estante", () => {
  assert.equal(isbn13("ISBN-10: 0-306-40615-2"), "9780306406157");
  assert.equal(isbn13("0-8044-2957-X"), "9780804429573");
  assert.equal(isbn13("978-0-14-143951-8"), isbn);
  for (const invalid of [
    "Rua 10",
    "0000000000000",
    "9780141439511",
    "978014143951",
    "0306406153",
  ])
    assert.equal(isbn13(invalid), null);
  const base = {
    title: "Título",
    author: "Autoria",
    coverUrl: null,
    workKey: null,
    editionKey: null,
  };
  const legacy = {
    ...base,
    workKey: "/works/OL12W",
    editionKey: "/books/OL321M",
  };
  assert.equal(identityOf(createBook.parse(legacy)), "/works/OL12W");
  assert.equal(
    identityOf(createBook.parse({ ...base, editionKey: "isbn:" + isbn })),
    "isbn:" + isbn,
  );
  assert.equal(identityOf(base), identityOf({ ...base, title: " TÍTULO " }));
  assert.equal(
    createBook.safeParse({ ...base, workKey: "google:volume_1" }).success,
    false,
  );
  assert.equal(
    createBook.safeParse({ ...base, editionKey: "isbn:9780141439511" }).success,
    false,
  );
});

test("a busca por nome destaca o título exato e conserva outras obras na ordem recebida", () => {
  const docs = [
    { key: "/works/OL1W", title: "Arthur, o jogador" },
    { key: "/works/OL2W", title: "Игрок", editions: { docs: [{ key: "/books/OL2M", title: "O Jogador" }] } },
    { key: "/works/OL3W", title: "A hipótese do amor" },
  ];
  assert.deepEqual(searchResults(docs, null, "  O jogador ").map((book) => book.title), [
    "O Jogador", "Arthur, o jogador", "A hipótese do amor",
  ]);
  assert.equal(searchResults(docs, null, "a hipotese do amor")[0].title, "A hipótese do amor");
});

test("a Open Library não apresenta uma edição diferente ou sem ISBN em pesquisas exatas", () => {
  const book = {
    key: "/works/OL1W",
    title: "Obra",
    cover_i: 8,
    editions: {
      docs: [
        {
          key: "/books/OL2M",
          title: "Outra edição",
          isbn: [brazilian],
          cover_i: 3,
        },
        { key: "/books/OL3M", title: "Sem confirmação", cover_i: 4 },
        {
          key: "/books/OL9M",
          title: "Edição correta",
          isbn: ["0141439513"],
          cover_i: 9,
        },
      ],
    },
  };
  const items = searchResults(
    [book, { key: "/works/OL5W", title: "Outra obra" }],
    isbn,
  );
  assert.deepEqual(
    items.map((b) => [b.workKey, b.editionKey, b.coverUrl]),
    [
      [
        "/works/OL1W",
        "/books/OL9M",
        "https://covers.openlibrary.org/b/id/9-M.jpg",
      ],
    ],
  );
});

test("separa Google da consulta padrão, que busca o ISBN brasileiro em paralelo", async (t) => {
  const old = process.env.GOOGLE_BOOKS_API_KEY;
  process.env.GOOGLE_BOOKS_API_KEY = "fixture-catalogo";
  t.after(() => {
    if (old === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = old;
  });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const address = new URL(url);
    calls.push(address.hostname);
    assert.equal(address.href.includes("fixture-catalogo"), false);
    assert.equal(options.redirect, "error");
    await gate;
    if (address.hostname === "www.googleapis.com") {
      assert.equal(options.headers["X-Goog-Api-Key"], "fixture-catalogo");
      assert.equal(address.searchParams.get("q"), "isbn:" + brazilian);
      assert.equal(address.searchParams.has("langRestrict"), false);
      const second = volume("A_2", "Primeiro");
      second.volumeInfo.imageLinks.thumbnail =
        "https://books.google.com/books/content?key=nao-exibir";
      return Response.json({
        totalItems: 2,
        items: [volume("Z_1", "Último"), second],
      });
    }
    assert.equal(options.headers["X-Goog-Api-Key"], undefined);
    if (address.hostname === "brasilapi.com.br") {
      assert.equal(
        address.searchParams.get("providers"),
        "cbl,mercado-editorial",
      );
      return Response.json({
        isbn: brazilian,
        title: "BR",
        authors: ["Pessoa"],
        cover_url: null,
        provider: "cbl",
      });
    }
    assert.equal(address.hostname, "openlibrary.org");
    assert.match(address.searchParams.get("fields"), /editions\.isbn/);
    return Response.json({
      docs: [{
        key: "/works/OL7W",
        title: "BR",
        editions: { docs: [{ key: "/books/OL7M", isbn: [brazilian] }] },
      }],
    });
  });
  const catalog = new CatalogSearch(
    new OpenLibraryCatalog(),
    new GoogleBooksCatalog(),
    new BrasilCatalog(),
  );
  const searching = catalog.search(brazilian);
  assert.deepEqual(calls, ["brasilapi.com.br", "openlibrary.org"]);
  release();
  const groups = await searching;
  assert.deepEqual(groups.map((g) => g.source), ["brasil-api", "open-library"]);
  assert.equal(groups[0].books[0].editionKey, "isbn:" + brazilian);
  assert.equal(groups[0].matchedIsbn, brazilian);
  assert.equal(groups[1].matchedIsbn, brazilian);
  assert.equal(groups[1].books[0].editionKey, "/books/OL7M");
  calls.length = 0;
  const googleGroups = await catalog.search(brazilian, "google-books");
  assert.deepEqual(calls, ["www.googleapis.com"]);
  assert.deepEqual(googleGroups.map((g) => g.source), ["google-books"]);
  assert.equal(googleGroups[0].matchedIsbn, undefined);
  assert.deepEqual(
    googleGroups[0].books.map((b) => b.title),
    ["Último", "Primeiro"],
  );
  assert.ok(
    googleGroups[0].books[0].coverUrl.startsWith("https://books.google.com/"),
  );
  assert.equal(googleGroups[0].books[1].coverUrl, null);
});

test("consulta em português no Google e amplia apenas quando não há resultados", async (t) => {
  const opts = ["pt", null];
  const old = process.env.GOOGLE_BOOKS_API_KEY;
  process.env.GOOGLE_BOOKS_API_KEY = "fixture-catalogo";
  t.after(() => {
    if (old === undefined) delete process.env.GOOGLE_BOOKS_API_KEY;
    else process.env.GOOGLE_BOOKS_API_KEY = old;
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(new URL(url).searchParams.get("langRestrict"), opts.shift());
    return Response.json(
      opts.length
        ? { totalItems: 0 }
        : { totalItems: 1, items: [volume("a", "Title")] },
    );
  });
  const result = await new GoogleBooksCatalog().search("Title", null);
  assert.equal(result[0].title, "Title");
  assert.equal(opts.length, 0);
});

test("separa ausência de resultados, falha parcial, indisponibilidade total e Google desligado", async () => {
  const offline = async () => {
    throw new Error("indisponível");
  };
  let googleCalls = 0,
    brasilCalls = 0;
  const catalog = new CatalogSearch(
    { search: offline },
    {
      enabled: false,
      search: async () => {
        googleCalls++;
        return [];
      },
    },
    {
      search: async () => {
        brasilCalls++;
        return [];
      },
    },
  );
  const groups = await catalog.search(brazilian);
  assert.deepEqual(
    groups.map((g) => g.status),
    ["ok", "unavailable"],
  );
  await assert.rejects(
    catalog.search("Título"),
    (error) => error.getStatus() === 503,
  );
  await assert.rejects(
    catalog.search("9780141439511"),
    (error) => error.getStatus() === 503,
  );
  await assert.rejects(
    catalog.search(isbn),
    (error) => error.getStatus() === 503,
  );
  await assert.rejects(
    catalog.search(brazilian, "google-books"),
    (error) => error.getStatus() === 503,
  );
  assert.equal(googleCalls, 0);
  assert.equal(brasilCalls, 1);
});

test("compartilha requisições idênticas, honra no-store e impede rajadas após 429", async (t) => {
  let calls = 0;
  let cached = false;
  let throttled = false;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (throttled)
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    return Response.json([], {
      headers: { "Cache-Control": cached ? "public, max-age=60" : "no-store" },
    });
  });
  const reader = new CatalogReader("Teste", 0, 60000);
  const request = (path = "book") =>
    reader.load(new URL("https://example.test/" + path), (data) => data);
  await Promise.all([request(), request()]);
  assert.equal(calls, 1);
  cached = true;
  await request();
  await request();
  assert.equal(calls, 2);
  throttled = true;
  await assert.rejects(request("nova"));
  await assert.rejects(request("outra"));
  assert.equal(calls, 3);
});
