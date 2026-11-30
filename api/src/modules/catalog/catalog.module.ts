import { Module } from "@nestjs/common";
import { Catalog } from "./catalog.js";
import { CatalogController } from "./catalog.controller.js";
import { OpenLibraryCatalog } from "./open-library.catalog.js";

@Module({
  controllers: [CatalogController],
  providers: [{ provide: Catalog, useClass: OpenLibraryCatalog }],
})
export class CatalogModule {}
