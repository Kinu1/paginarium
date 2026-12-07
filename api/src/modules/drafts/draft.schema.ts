import { z } from "zod";
import { uuid } from "../../platform/http/validation.js";

const id = uuid;
const bookRevision = z.number().int().min(1).max(2147483646);
const shortDate = z.string().max(10).regex(/^(?:\d{4}-\d{2}(?:-\d{2})?)?$/);
const numberOrNull = z.number().finite().nullish().transform(value => value ?? null);
// A ficha pode estar no meio de uma edição, inclusive com a conclusão vazia.
const reading = z.strictObject({
  id, format: z.enum(["physical", "ebook", "audio"]),
  started: shortDate.nullish().transform(value => value ?? null),
  currentPage: numberOrNull, totalPages: numberOrNull, progressPercent: numberOrNull,
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(20000),
  finished: shortDate.nullable(), rating: z.number().min(0).max(5).multipleOf(.25).nullable(),
  favorite: z.boolean(), review: z.string().max(120000),
});
const snapshot = z.strictObject({
  id, revision: bookRevision,
  title: z.string().max(500), author: z.string().max(500),
  coverUrl: z.string().max(2048).nullable(),
  workKey: z.string().max(2048).nullable(), editionKey: z.string().max(2048).nullable(),
  status: z.enum(["want", "reading", "rereading", "read", "abandoned"]),
  tags: z.array(z.string().max(64)).max(40), plannedYears: z.array(z.number().int().min(1).max(9999)).max(250),
  readings: z.array(reading).max(300).refine(items => new Set(items.map(item => item.id)).size === items.length),
});

export function draftInput(bookId: string) {
  return z.strictObject({
    revision: z.number().int().min(0).max(2147483646),
    draft: z.strictObject({ base: snapshot, book: snapshot, readingId: z.union([id, z.literal("")]) }).nullable(),
  }).refine(({ draft }) => !draft || (draft.base.id === bookId && draft.book.id === bookId &&
    draft.book.revision === draft.base.revision),
    "O rascunho deve pertencer à ficha aberta.");
}

export const importInput = z.strictObject({
  version: z.literal(1),
  owner: z.string().min(1).max(128),
  entries: z.array(z.strictObject({
    bookId: id, readingId: id,
    review: z.string().min(1).max(30000).refine(value => value.trim().length > 0),
  })).min(1).max(100),
});
