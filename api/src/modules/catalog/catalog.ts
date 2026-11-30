import type { CatalogBook } from "../../../../shared/contracts.js";

export type { CatalogBook };
export abstract class Catalog {
  abstract search(query: string): Promise<CatalogBook[]>;
  abstract editions(workKey: string, author: string): Promise<CatalogBook[]>;
}
