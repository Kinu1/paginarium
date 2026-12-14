import { randomUUID } from "node:crypto";
import type {
  Book,
  Reading,
  YearState,
} from "../../../../../shared/contracts.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { Database } from "../../../platform/database/database.js";
import { lockOwnedBooks } from "../../../platform/database/lock-owned-books.js";
import { DomainError } from "../../../shared/domain-error.js";
import type {
  BookFields,
  BookMetadata,
  Cover,
  LibraryRepository,
  NewBook,
  ReadingProgress,
  YearChanges,
} from "../library.repository.js";

export type BookLinkCleaner = (
  tx: Prisma.TransactionClient,
  owner: string,
  bookId: string,
) => Promise<void>;

export const bookView = {
  id: true,
  title: true,
  author: true,
  coverUrl: true,
  workKey: true,
  editionKey: true,
  revision: true,
  status: true,
  tags: true,
  plannedYears: true,
  readings: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      format: true,
      started: true,
      currentPage: true,
      totalPages: true,
      progressPercent: true,
      days: true,
      finished: true,
      rating: true,
      favorite: true,
      review: true,
    },
  },
} satisfies Prisma.BookSelect;
const yearView = {
  revision: true,
  squares: true,
  squareLabels: true,
  letters: true,
  colors: true,
  monthly: true,
  rounds: true,
} as const;

const conflict = () =>
  new DomainError(
    "conflict",
    "O diário foi alterado em outro dispositivo. Recarregue para continuar.",
  );
const dbCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

const coverPath = (id: string) => "/books/" + id + "/cover";

async function missingOrConflict(
  tx: Prisma.TransactionClient,
  owner: string,
  id: string,
): Promise<never> {
  if (!(await tx.book.count({ where: { owner, id } })))
    throw new DomainError("not-found", "Livro não encontrado.");
  throw conflict();
}

export class PrismaLibraryRepository implements LibraryRepository {
  constructor(
    private readonly db: Database,
    private readonly cleaners: readonly BookLinkCleaner[],
  ) {}

  list(owner: string) {
    return this.db.book.findMany({
      where: { owner },
      select: bookView,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }) as Promise<Book[]>;
  }

  async add(owner: string, book: NewBook, identity: string, cover?: Cover) {
    const id = randomUUID();
    const filter = { owner_identity: { owner, identity } };
    // A restrição única também protege duas inclusões simultâneas vindas de aparelhos diferentes.
    try {
      return (await this.db.book.upsert({
        where: filter,
        update: {},
        create: {
          ...book,
          owner,
          identity,
          id,
          ...(cover && {
            coverUrl: coverPath(id),
            uploadedCover: { create: cover },
          }),
        },
        select: bookView,
      })) as Book;
    } catch (error) {
      if (dbCode(error, "P2002"))
        return this.db.book.findUniqueOrThrow({
          where: filter,
          select: bookView,
        }) as Promise<Book>;
      throw error;
    }
  }

  async metadata(
    owner: string,
    id: string,
    input: BookMetadata,
    identify: (current: NewBook) => string,
    cover?: Cover,
  ) {
    const { revision, ...changes } = input;
    try {
      return await this.db.$transaction(async (tx) => {
        const original = await tx.book.findFirst({
          where: { id, owner },
          select: {
            title: true,
            author: true,
            workKey: true,
            editionKey: true,
          },
        });
        if (!original)
          throw new DomainError("not-found", "Livro não encontrado.");
        const updated = await tx.book.updateMany({
          where: { id, owner, revision },
          data: {
            ...changes,
            identity: identify(original),
            revision: { increment: 1 },
            ...(cover && { coverUrl: coverPath(id) }),
          },
        });
        if (!updated.count) return missingOrConflict(tx, owner, id);
        if (cover)
          await tx.bookCover.upsert({
            where: { bookId: id },
            create: { bookId: id, ...cover },
            update: cover,
          });
        else if (changes.coverUrl !== undefined)
          await tx.bookCover.deleteMany({ where: { bookId: id } });
        return tx.book.findUniqueOrThrow({
          where: { id },
          select: bookView,
        }) as Promise<Book>;
      });
    } catch (error) {
      if (dbCode(error, "P2002"))
        throw new DomainError(
          "conflict",
          "Este livro já está na estante com o mesmo título e autoria.",
        );
      throw error;
    }
  }

  async cover(owner: string, id: string) {
    return this.db.bookCover.findFirst({
      where: { bookId: id, book: { owner } },
      select: { mime: true, bytes: true },
    });
  }

  async remove(owner: string, id: string, revision: number) {
    await this.db.$transaction(async (tx) => {
      const deleted = await tx.book.deleteMany({
        where: { owner, id, revision },
      });
      if (!deleted.count) return missingOrConflict(tx, owner, id);
      for (const clean of this.cleaners) await clean(tx, owner, id);
    });
  }

  async save(
    owner: string,
    id: string,
    revision: number,
    fields: BookFields,
    prepare: (previous: (ReadingProgress & { id: string })[]) => Reading[],
  ) {
    return this.db.$transaction(async (tx) => {
      const changed = await tx.book.updateMany({
        where: { id, owner, revision },
        data: { ...fields, revision: { increment: 1 } },
      });
      if (!changed.count) return missingOrConflict(tx, owner, id);
      const existing = await tx.reading.findMany({
        where: { bookId: id },
        select: {
          id: true,
          started: true,
          currentPage: true,
          totalPages: true,
          progressPercent: true,
        },
      });
      const complete = prepare(existing).map((data, position) => ({
        ...data,
        position,
        bookId: id,
      }));
      await tx.reading.deleteMany({ where: { bookId: id } });
      if (complete.length) await tx.reading.createMany({ data: complete });
      return tx.book.findFirstOrThrow({
        where: { id, owner },
        select: bookView,
      }) as Promise<Book>;
    });
  }

  year(owner: string, year: number) {
    return this.db.journalYear.findUnique({
      where: { owner_year: { owner, year } },
      select: yearView,
    }) as Promise<YearState | null>;
  }

  async saveYear(owner: string, year: number, input: YearChanges, ids: string[]) {
    const { revision, ...maps } = input;
    try {
      return await this.db.$transaction(async (tx) => {
        await lockOwnedBooks(tx, owner, ids);
        if (revision === 0)
          return tx.journalYear.create({
            data: { ...maps, owner, year, revision: 1 },
            select: yearView,
          }) as Promise<YearState>;
        const changed = await tx.journalYear.updateMany({
          where: { owner, year, revision },
          data: { ...maps, revision: { increment: 1 } },
        });
        if (!changed.count) throw conflict();
        return tx.journalYear.findUniqueOrThrow({
          where: { owner_year: { owner, year } },
          select: yearView,
        }) as Promise<YearState>;
      });
    } catch (error) {
      if (dbCode(error, "P2002")) throw conflict();
      throw error;
    }
  }
}
