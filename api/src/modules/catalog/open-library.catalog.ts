import { Injectable } from "@nestjs/common";
import type { CatalogBook } from "./catalog.js";
import { CatalogReader } from "./catalog-reader.js";
import { isbn13 } from "./isbn.js";

type Edition = {
  title?: string;
  key?: string;
  cover_i?: number;
  covers?: number[];
  language?: string[];
  isbn?: string[];
  languages?: { key: string }[];
};
type Work = Edition & {
  author_name?: string[];
  editions?: { docs?: Edition[] };
};

function normalizedTitle(value: string) {
  return value.normalize("NFKD").toLocaleLowerCase("pt-BR")
    .replace(/[\p{M}\p{Cc}]/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function cover(id?: number) {
  return id && id > 0
    ? `https://covers.openlibrary.org/b/id/${id}-M.jpg`
    : null;
}
function makeEdition(
  workKey: string,
  author: string,
  ed: Edition,
  title: string,
) {
  return {
    workKey,
    author,
    title: ed.title || title,
    editionKey: ed.key?.match(/^\/books\/OL\d+M$/)?.[0] || null,
    coverUrl: cover(ed.cover_i ?? ed.covers?.find((id) => id > 0)),
  };
}
export function searchResults(
  docs: Work[],
  isbn: string | null = null,
  query = "",
): CatalogBook[] {
  const result = new Map<string, CatalogBook>();
  for (const work of docs) {
    if (!work.key || !/^\/works\/OL\d+W$/.test(work.key) || !work.title)
      continue;
    const author = work.author_name?.join(", ") || "Autoria não informada";
    const editions = work.editions?.docs;
    if (editions?.length) {
      for (const ed of editions) {
        if (isbn && !ed.isbn?.some((id) => isbn13(id) === isbn)) continue;
        const b = makeEdition(work.key, author, ed, work.title);
        if (isbn && !b.editionKey) continue;
        result.set(b.editionKey ?? work.key, b);
      }
    } else if (!isbn) {
      result.set(work.key, {
        workKey: work.key,
        editionKey: null,
        author,
        title: work.title,
        coverUrl: cover(work.cover_i),
      });
    }
  }
  const books = [...result.values()];
  const title = isbn ? "" : normalizedTitle(query);
  if (!title) return books;
  const matches = new Set(books.filter((book) => normalizedTitle(book.title) === title));
  return books.sort((a, b) => Number(matches.has(b)) - Number(matches.has(a)));
}

@Injectable()
export class OpenLibraryCatalog {
  private readonly reader = new CatalogReader("Open Library", 1100, 600000, 12_000);

  search(query: string) {
    const isbn = isbn13(query);
    const params = new URLSearchParams({
      q: isbn ? "isbn:" + isbn : query,
      ...(isbn ? {} : { lang: "pt" }),
      limit: "18",
      fields:
        "key,title,author_name,cover_i,editions,editions.key,editions.title,editions.cover_i,editions.language" +
        (isbn ? ",editions.isbn" : ""),
    });
    return this.load("search:" + params, "/search.json?" + params, (payload) =>
      searchResults((payload as { docs: Work[] }).docs, isbn, query),
    );
  }

  editions(key: string, author: string) {
    return this.load(
      "editions:" + key + ":" + author,
      key + "/editions.json?limit=100",
      (payload) => {
        const entries = (payload as { entries: Edition[] }).entries;
        const portuguese = (e: Edition) =>
          e.languages?.some((l) => l.key === "/languages/por") ? 1 : 0;
        return entries
          .filter((e) => e.title && /^\/books\/OL\d+M$/.test(e.key || ""))
          .sort((a, b) => portuguese(b) - portuguese(a))
          .map((ed) => makeEdition(key, author, ed, ed.title!));
      },
    );
  }

  private load(
    key: string,
    path: string,
    convert: (payload: unknown) => CatalogBook[],
  ) {
    const contact = process.env.OPEN_LIBRARY_CONTACT?.trim();
    return this.reader.load(new URL(path, "https://openlibrary.org"), convert, {
      key,
      headers: {
        "User-Agent": contact
          ? `Paginarium/1.0 (${contact}; +https://github.com/Kinu1/paginarium)`
          : "Paginarium/1.0 (+https://github.com/Kinu1/paginarium)",
      },
    });
  }
}
