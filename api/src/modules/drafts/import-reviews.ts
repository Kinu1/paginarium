import type { Book, Reading } from "../../../../shared/contracts.js";
import type { Draft, ImportedReview } from "../../../../shared/drafts.js";

function withImportedReview(saved: string, imported: string) {
  if (!saved || imported.includes(saved)) return imported;
  if (saved.includes(imported)) return saved;
  return saved + "\n\n" + imported;
}

/** A importação edita uma cópia da ficha. O livro e suas leituras persistidas são a base da revisão. */
export function restoreReviews(base: Book, entries: ImportedReview[]) {
  const book = structuredClone(base);
  let readingId = "";
  let imported = 0;
  for (const entry of entries) {
    let reading = book.readings.find(item => item.id === entry.readingId);
    if (!reading) {
      reading = book.readings.find(item => item.finished === null);
      if (!reading) {
        if (book.readings.length >= 300) continue;
        const newReading: Reading = {
          id: entry.readingId, format: "physical", started: null, currentPage: null, totalPages: null,
          progressPercent: null, days: [], finished: null, rating: null, favorite: false, review: "",
        };
        book.status = book.readings.some(item => item.finished) ? "rereading" : "reading";
        book.readings.push(newReading);
        reading = newReading;
      }
    }
    const review = withImportedReview(reading.review, entry.review);
    if (review === reading.review || review.length > 120000) continue;
    reading.review = review;
    if (!readingId) readingId = reading.id;
    imported++;
  }
  const draft: Draft | null = imported ? { base, book, readingId } : null;
  return { draft, imported };
}
