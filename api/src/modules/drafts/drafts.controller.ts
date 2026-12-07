import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Param, Post, Put } from "@nestjs/common";
import { Owner } from "../../platform/auth/firebase.guard.js";
import { parse, parseId } from "../../platform/http/validation.js";
import { draftInput, importInput } from "./draft.schema.js";
import { PrismaDraftsStore } from "./prisma-drafts.store.js";

@Controller()
export class DraftsController {
  constructor(private readonly drafts: PrismaDraftsStore) {}

  @Get("books/:id/draft")
  @Header("Cache-Control", "private, no-store")
  read(@Owner() owner: string, @Param("id") id: string) {
    return this.drafts.read(owner, parseId(id));
  }

  @Put("books/:id/draft")
  @Header("Cache-Control", "private, no-store")
  write(@Owner() owner: string, @Param("id") id: string, @Body() body: unknown) {
    const bookId = parseId(id);
    return this.drafts.write(owner, bookId, parse(draftInput(bookId), body));
  }

  @Post("drafts/import")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  importReviews(@Owner() owner: string, @Body() body: unknown) {
    const file = parse(importInput, body);
    if (file.owner !== owner) throw new ForbiddenException("Este arquivo pertence a outra conta.");
    return this.drafts.importReviews(owner, file.entries);
  }
}
