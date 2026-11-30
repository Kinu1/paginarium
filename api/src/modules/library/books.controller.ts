import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { LibraryService } from "./library.service.js";
import { Owner } from "../../platform/auth/firebase.guard.js";
import { parse, parseId } from "../../platform/http/validation.js";
import {
  bookInput,
  checkCover,
  CoverInterceptor,
  type UploadedCover,
} from "./book-cover.js";
import {
  createBook,
  parseRevision,
  patchBook,
  updateBook,
} from "./library.schema.js";

@Controller("books")
export class BooksController {
  constructor(private readonly library: LibraryService) {}
  @Get() list(@Owner() owner: string) {
    return this.library.list(owner);
  }
  @Post()
  @UseInterceptors(CoverInterceptor)
  async add(
    @Owner() owner: string,
    @Body() body: unknown,
    @Headers("content-type") contentType: string,
    @UploadedFile() file?: UploadedCover,
  ) {
    return this.library.add(
      owner,
      bookInput(contentType, body, createBook),
      await checkCover(file),
    );
  }
  @Patch(":id")
  @UseInterceptors(CoverInterceptor)
  async metadata(
    @Owner() owner: string,
    @Param("id") id: string,
    @Body() body: unknown,
    @Headers("content-type") contentType: string,
    @UploadedFile() file?: UploadedCover,
  ) {
    return this.library.metadata(
      owner,
      parseId(id),
      bookInput(contentType, body, patchBook),
      await checkCover(file),
    );
  }
  @Get(":id/cover")
  @Header("Cache-Control", "private, no-store")
  async cover(@Owner() owner: string, @Param("id") id: string) {
    const { bytes, mime } = await this.library.cover(owner, parseId(id));
    return new StreamableFile(bytes, { type: mime, length: bytes.byteLength });
  }
  @Delete(":id")
  @HttpCode(204)
  remove(
    @Owner() owner: string,
    @Param("id") id: string,
    @Query("revision") revision: unknown,
  ) {
    return this.library.remove(owner, parseId(id), parseRevision(revision));
  }
  @Put(":id") save(
    @Owner() owner: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.library.save(owner, parseId(id), parse(updateBook, body));
  }
}
