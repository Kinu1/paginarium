import type {
  Book,
  CatalogBook,
  Reading,
  YearState,
} from "../../../../shared/contracts.js";

export type NewBook = Pick<CatalogBook, "title" | "author"> &
  Partial<Omit<CatalogBook, "title" | "author">>;
export type BookMetadata = Partial<
  Pick<CatalogBook, "title" | "author" | "coverUrl">
> &
  Pick<Book, "revision">;
export type ReadingProgress = Pick<
  Reading,
  "started" | "currentPage" | "totalPages" | "progressPercent"
>;
export type ReadingInput = Omit<Reading, keyof ReadingProgress> &
  Partial<ReadingProgress>;
export type BookFields = Pick<Book, "status" | "tags" | "plannedYears">;
export type BookChanges = BookFields &
  Pick<Book, "revision"> & { readings: ReadingInput[] };
export type Cover = { bytes: Uint8Array<ArrayBuffer>; mime: string };
export type YearChanges = Omit<YearState, "squareLabels"> &
  Partial<Pick<YearState, "squareLabels">>;

export interface LibraryRepository {
  list(owner: string): Promise<Book[]>;
  add(
    owner: string,
    book: NewBook,
    identity: string,
    cover?: Cover,
  ): Promise<Book>;
  metadata(
    owner: string,
    id: string,
    input: BookMetadata,
    identify: (current: NewBook) => string,
    cover?: Cover,
  ): Promise<Book>;
  cover(owner: string, id: string): Promise<Cover | null>;
  remove(owner: string, id: string, revision: number): Promise<void>;
  save(
    owner: string,
    id: string,
    revision: number,
    fields: BookFields,
    prepare: (previous: (ReadingProgress & { id: string })[]) => Reading[],
  ): Promise<Book>;
  year(owner: string, year: number): Promise<YearState | null>;
  saveYear(
    owner: string,
    year: number,
    input: YearChanges,
    bookIds: string[],
  ): Promise<YearState>;
}
