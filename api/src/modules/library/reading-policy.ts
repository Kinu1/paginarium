import { createHash } from "node:crypto";
import type { Reading } from "../../../../shared/contracts.js";
import { DomainError } from "../../shared/domain-error.js";
import type {
  BookChanges,
  NewBook,
  ReadingInput,
  ReadingProgress,
} from "./library.repository.js";

const normalize = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

export function identityOf(book: NewBook) {
  return (
    book.workKey ??
    book.editionKey ??
    createHash("sha256")
      .update(JSON.stringify([normalize(book.title), normalize(book.author)]))
      .digest("hex")
  );
}

export function readingIssues(r: ReadingInput) {
  const issues: { field?: keyof Reading; message: string }[] = [];
  if (
    r.format !== "audio" &&
    r.currentPage != null &&
    r.totalPages != null &&
    r.currentPage > r.totalPages
  ) {
    issues.push({
      field: "currentPage",
      message: "A página atual supera o total de páginas.",
    });
  }
  const start = r.started;
  if (
    start &&
    (r.days.some((day) => day < start) ||
      (r.finished && start.slice(0, r.finished.length) > r.finished))
  ) {
    issues.push({
      field: "started",
      message: "O início precisa anteceder as datas registradas e a conclusão.",
    });
  }
  if (!r.finished && (r.favorite || r.rating !== null))
    issues.push({
      message: "Conclua a leitura antes de avaliar ou favoritar.",
    });
  const end = r.finished;
  if (end && r.days.some((day) => day.slice(0, end.length) > end))
    issues.push({
      field: "days",
      message:
        "O último dia registrado deve ser anterior ou igual à conclusão.",
    });
  return issues;
}

export function bookIssues(book: Pick<BookChanges, "status" | "readings">) {
  const issues: { field: "readings" | "status"; message: string }[] = [];
  if (new Set(book.readings.map((r) => r.id)).size !== book.readings.length)
    issues.push({
      field: "readings",
      message: "As leituras devem ter identificadores distintos.",
    });
  if (book.readings.filter((r) => !r.finished).length > 1)
    issues.push({
      field: "readings",
      message: "Apenas uma leitura pode estar em andamento.",
    });
  if (
    book.status === "read" &&
    (!book.readings.length || book.readings.some((r) => !r.finished))
  )
    issues.push({
      field: "status",
      message: "Informe a conclusão de cada leitura.",
    });
  return issues;
}

export function completeReadings(
  readings: ReadingInput[],
  existing: (ReadingProgress & { id: string })[],
): Reading[] {
  const previous = new Map(existing.map((row) => [row.id, row]));
  return readings.map((entry) => {
    // Clientes antigos omitem o progresso. Uma alteração explícita para null precisa prevalecer.
    const data = { ...previous.get(entry.id), ...entry };
    const issue = readingIssues(data)[0];
    if (issue) throw new DomainError("invalid", issue.message);
    const pages =
      data.format === "physical" ||
      (data.format === "ebook" &&
        (data.currentPage != null || data.totalPages != null));
    const currentPage = pages ? (data.currentPage ?? null) : null;
    const totalPages = pages ? (data.totalPages ?? null) : null;
    const progressPercent = pages
      ? currentPage !== null && totalPages !== null
        ? Math.round((100 * currentPage) / totalPages)
        : null
      : (data.progressPercent ?? null);
    return {
      ...data,
      started: data.started ?? null,
      currentPage,
      totalPages,
      progressPercent,
    };
  });
}
