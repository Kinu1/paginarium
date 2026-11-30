import type { Prisma } from "../../../generated/prisma/client.js";

type Transaction = Prisma.TransactionClient;
const groups = ["squares", "letters", "colors", "monthly", "rounds"] as const;

export async function clearYearBook(
  tx: Transaction,
  owner: string,
  bookId: string,
) {
  // Bloqueia somente diários que referenciam o livro; jsonb_path_exists compara os valores dos cinco mapas.
  const affected = await tx.$queryRaw<{ year: number }[]>`
    SELECT year FROM "JournalYear"
    WHERE owner = ${owner}
      AND jsonb_path_exists(jsonb_build_array(squares, letters, colors, monthly, rounds),
        '$[*].* ? (@ == $book)', jsonb_build_object('book', ${bookId}::text))
    ORDER BY year FOR UPDATE`;
  for (const { year } of affected) {
    const current = await tx.journalYear.findUniqueOrThrow({
      where: { owner_year: { owner, year } },
    });
    const clean: Record<string, Record<string, string>> = {};
    for (const group of groups) {
      const entries = Object.entries(current[group] as Record<string, string>);
      if (entries.some(([, id]) => id === bookId))
        clean[group] = Object.fromEntries(
          entries.filter(([, id]) => id !== bookId),
        );
    }
    if (Object.keys(clean).length)
      await tx.journalYear.update({
        where: { owner_year: { owner, year } },
        data: { ...clean, revision: { increment: 1 } },
      });
  }
}
