import { Controller, Get, Query } from "@nestjs/common";
import { Catalog } from "./catalog.js";
import { CatalogSearch } from "./catalog-search.js";
import { parseWork, parseQuery, parseSource } from "./catalog.schema.js";

@Controller("catalog")
export class CatalogController {
  constructor(
    private readonly catalog: Catalog,
    private readonly searchService: CatalogSearch,
  ) {}
  @Get("sources") sources() {
    return this.searchService.sources();
  }
  @Get("search") grouped(
    @Query("q") query: unknown,
    @Query("source") source: unknown,
  ) {
    return this.searchService.search(parseQuery(query), parseSource(source));
  }
  @Get() search(@Query("q") q: unknown) {
    return this.catalog.search(parseQuery(q));
  }
  @Get("editions") editions(
    @Query("workKey") key: unknown,
    @Query("author") author: unknown,
  ) {
    return this.catalog.editions(
      parseWork(key),
      parseQuery(author ?? "Autoria não informada"),
    );
  }
}
