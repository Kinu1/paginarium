import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { Owner } from "../../platform/auth/firebase.guard.js";
import { parse } from "../../platform/http/validation.js";
import { LibraryService } from "./library.service.js";
import { parseYear, updateYear } from "./library.schema.js";

@Controller("years")
export class YearsController {
  constructor(private readonly library: LibraryService) {}
  @Get(":year") get(@Owner() owner: string, @Param("year") year: string) {
    return this.library.year(owner, parseYear(year));
  }
  @Put(":year") save(
    @Owner() owner: string,
    @Param("year") year: string,
    @Body() body: unknown,
  ) {
    return this.library.saveYear(
      owner,
      parseYear(year),
      parse(updateYear, body),
    );
  }
}
