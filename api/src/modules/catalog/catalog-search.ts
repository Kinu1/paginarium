import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type {
  CatalogGroup,
  CatalogSource,
} from "../../../../shared/contracts.js";
import { OpenLibraryCatalog } from "./open-library.catalog.js";
import { BrasilCatalog, GoogleBooksCatalog } from "./external-catalogs.js";
import { isbn13 } from "./isbn.js";
import type { CatalogBook } from "./catalog.js";

@Injectable()
export class CatalogSearch {
  constructor(
    private readonly openLibrary: OpenLibraryCatalog,
    private readonly google: GoogleBooksCatalog,
    private readonly brazil: BrasilCatalog,
  ) {}

  sources() {
    return { googleBooks: this.google.enabled };
  }

  async search(query: string): Promise<CatalogGroup[]> {
    const isbn = isbn13(query);
    const requests: [CatalogSource, Promise<CatalogBook[]>][] = [];
    if (isbn && /^978(?:65|85)/.test(isbn))
      requests.push(["brasil-api", this.brazil.search(isbn)]);
    requests.push(["open-library", this.openLibrary.search(query)]);
    if (this.google.enabled)
      requests.push(["google-books", this.google.search(query, isbn)]);
    const results = await Promise.allSettled(
      requests.map(([, result]) => result),
    );
    if (results.every((result) => result.status === "rejected"))
      throw new ServiceUnavailableException(
        "Os catálogos estão indisponíveis. Tente novamente ou adicione o livro manualmente.",
      );
    return results.map((result, i) => ({
      source: requests[i][0],
      status: result.status === "fulfilled" ? "ok" : "unavailable",
      books: result.status === "fulfilled" ? result.value : [],
    }));
  }
}
