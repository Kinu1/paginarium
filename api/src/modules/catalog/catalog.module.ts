import { Module } from "@nestjs/common";
import { Catalog } from "./catalog.js";
import { CatalogController } from "./catalog.controller.js";
import { OpenLibraryCatalog } from "./open-library.catalog.js";
import { BrasilCatalog, GoogleBooksCatalog } from "./external-catalogs.js";
import { CatalogSearch } from "./catalog-search.js";

@Module({
  controllers: [CatalogController],
  providers: [
    OpenLibraryCatalog,
    BrasilCatalog,
    GoogleBooksCatalog,
    CatalogSearch,
    { provide: Catalog, useExisting: OpenLibraryCatalog },
  ],
})
export class CatalogModule {}
