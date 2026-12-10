import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { CatalogBook } from "./catalog.js";
import { CatalogReader } from "./catalog-reader.js";
import { isbn13 } from "./isbn.js";

const text = z.string().trim().min(1).max(500);
const authors = (names?: string[] | null) =>
  names?.join(", ").slice(0, 500) || "Autoria não informada";
const googleItem = z.object({
  id: z.string().regex(/^[\w-]{1,80}$/),
  volumeInfo: z.object({
    title: text,
    authors: z.array(z.string()).optional(),
    imageLinks: z
      .object({
        thumbnail: z.string().optional(),
        smallThumbnail: z.string().optional(),
      })
      .optional(),
    industryIdentifiers: z
      .array(z.object({ type: z.string(), identifier: z.string() }))
      .optional(),
  }),
});

function imageUrl(
  value: string | undefined | null,
  google: boolean,
): string | null {
  if (!value) return null;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.port) return null;
  if (
    !url.hostname.includes(".") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) ||
    /\.(?:localhost|local|internal)$/i.test(url.hostname)
  )
    return null;
  if (
    [...url.searchParams.keys()].some((key) =>
      [
        "key",
        "access_token",
        "token",
        "signature",
        "x-goog-signature",
        "x-amz-signature",
      ].includes(key.toLowerCase()),
    )
  )
    return null;
  if (google) {
    if (
      ![
        "books.google.com",
        "books.google.com.br",
        "books.googleusercontent.com",
      ].includes(url.hostname) ||
      !["https:", "http:"].includes(url.protocol)
    )
      return null;
    url.protocol = "https:";
  }
  return url.protocol === "https:" ? url.href : null;
}

function googleResults(input: unknown): CatalogBook[] {
  const page = z
    .object({ totalItems: z.number(), items: z.array(z.unknown()).optional() })
    .parse(input);
  if (!page.items && page.totalItems > 0)
    throw new Error("Resposta incompleta");
  return (page.items ?? []).flatMap((item) => {
    const parsed = googleItem.safeParse(item);
    if (!parsed.success) return [];
    const { id, volumeInfo: volume } = parsed.data;
    const isbn = volume.industryIdentifiers
      ?.filter((v) => ["ISBN_13", "ISBN_10"].includes(v.type))
      .map((v) => isbn13(v.identifier))
      .find(Boolean);
    return [
      {
        title: volume.title,
        author: authors(volume.authors),
        workKey: "google:" + id,
        editionKey: isbn ? "isbn:" + isbn : null,
        coverUrl: imageUrl(
          volume.imageLinks?.thumbnail ?? volume.imageLinks?.smallThumbnail,
          true,
        ),
      },
    ];
  });
}

@Injectable()
export class GoogleBooksCatalog {
  private readonly reader = new CatalogReader("Google Books", 300, 0);
  get enabled() {
    return Boolean(process.env.GOOGLE_BOOKS_API_KEY?.trim());
  }
  async search(query: string, isbn: string | null) {
    const url = new URL("https://www.googleapis.com/books/v1/volumes");
    url.search = new URLSearchParams({
      q: isbn ? "isbn:" + isbn : query,
      maxResults: "16",
      printType: "books",
      orderBy: "relevance",
      fields:
        "totalItems,items(id,volumeInfo(title,authors,imageLinks,industryIdentifiers))",
    }).toString();
    const options = {
      headers: { "X-Goog-Api-Key": process.env.GOOGLE_BOOKS_API_KEY!.trim() },
    };
    if (!isbn) {
      url.searchParams.set("langRestrict", "pt");
      const portuguese = await this.reader.load(url, googleResults, options);
      if (portuguese.length) return portuguese;
      url.searchParams.delete("langRestrict");
    }
    return this.reader.load(url, googleResults, options);
  }
}

const brazilBook = z.object({
  isbn: z.string(),
  title: text,
  authors: z.array(z.string()).nullish(),
  cover_url: z.string().nullish(),
});
@Injectable()
export class BrasilCatalog {
  private readonly reader = new CatalogReader("BrasilAPI", 500, 600000);
  search(isbn: string) {
    const url = new URL("https://brasilapi.com.br/api/isbn/v1/" + isbn);
    url.searchParams.set("providers", "cbl,mercado-editorial");
    return this.reader.load(
      url,
      (input) => {
        const book = brazilBook.parse(input);
        if (isbn13(book.isbn) !== isbn) throw new Error("ISBN divergente");
        return [
          {
            title: book.title,
            author: authors(book.authors),
            workKey: null,
            editionKey: "isbn:" + isbn,
            coverUrl: imageUrl(book.cover_url, false),
          },
        ];
      },
      { missingIsEmpty: true },
    );
  }
}
