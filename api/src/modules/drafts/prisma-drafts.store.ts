import { Injectable } from "@nestjs/common";
import type { Book } from "../../../../shared/contracts.js";
import type { Draft, DraftVersion, ImportedReview } from "../../../../shared/drafts.js";
import { Prisma } from "../../generated/prisma/client.js";
import { Database } from "../../platform/database/database.js";
import { DomainError } from "../../shared/domain-error.js";
import { bookView } from "../library/persistence/prisma-library.repository.js";
import { restoreReviews } from "./import-reviews.js";

const missing = () => new DomainError("not-found", "Livro não encontrado.");
const conflict = () => new DomainError("conflict", "O rascunho mudou em outro acesso. Escolha qual versão recuperar.");
type Transaction = Prisma.TransactionClient;

async function lockBooks(tx: Transaction, owner: string, ids: string[]) {
  return tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Book" WHERE owner = ${owner}
      AND id IN (${Prisma.join(ids.map(id => Prisma.sql`${id}::uuid`))})
    ORDER BY id FOR UPDATE`;
}

function version(row: { revision: number; snapshot: Prisma.JsonValue } | null): DraftVersion {
  return { revision: row?.revision ?? 0, draft: row?.snapshot as unknown as Draft ?? null };
}

async function persist(tx: Transaction, bookId: string, draft: Draft | null) {
  const snapshot = draft ? draft as unknown as Prisma.InputJsonObject : Prisma.DbNull;
  const row = await tx.bookDraft.upsert({
    where: { bookId }, create: { bookId, snapshot },
    update: { revision: { increment: 1 }, snapshot },
  });
  return version(row);
}

@Injectable()
export class PrismaDraftsStore {
  constructor(private readonly db: Database) {}

  async read(owner: string, bookId: string) {
    const book = await this.db.book.findFirst({ where: { owner, id: bookId }, select: { draft: true } });
    if (!book) throw missing();
    return version(book.draft);
  }

  async write(owner: string, bookId: string, input: DraftVersion) {
    return this.db.$transaction(async tx => {
      if (!(await lockBooks(tx, owner, [bookId])).length) throw missing();
      const row = await tx.bookDraft.findUnique({ where: { bookId } });
      const current = version(row);
      if (input.revision !== current.revision) throw conflict();
      if (!input.draft && !current.draft) return current;
      return persist(tx, bookId, input.draft);
    });
  }

  async importReviews(owner: string, entries: ImportedReview[]) {
    const grouped = new Map<string, ImportedReview[]>();
    for (const item of entries) {
      const existing = grouped.get(item.bookId);
      if (existing) existing.push(item);
      else grouped.set(item.bookId, [item]);
    }
    return this.db.$transaction(async tx => {
      const owned = await lockBooks(tx, owner, [...grouped.keys()]);
      const books = await tx.book.findMany({
        where: { owner, id: { in: owned.map(book => book.id) } },
        select: { ...bookView, draft: { select: { snapshot: true } } },
      });
      let imported = 0;
      for (const { draft: current, ...book } of books) {
        if (current?.snapshot) continue;
        const restored = restoreReviews(book as Book, grouped.get(book.id)!);
        if (!restored.draft) continue;
        await persist(tx, book.id, restored.draft);
        imported += restored.imported;
      }
      return { imported, skipped: entries.length - imported };
    }, { timeout: 30000 });
  }
}
