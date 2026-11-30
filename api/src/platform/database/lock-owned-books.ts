import { Prisma } from "../../generated/prisma/client.js";
import { DomainError } from "../../shared/domain-error.js";

type Transaction = Prisma.TransactionClient;

// A referência existe enquanto o livro estiver bloqueado, inclusive em uma criação simultânea de vínculo.
export async function lockOwnedBooks(
  tx: Transaction,
  owner: string,
  ids: string[],
) {
  if (!ids.length) return;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Book" WHERE owner = ${owner} AND id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
    ORDER BY id FOR SHARE`;
  if (rows.length !== ids.length)
    throw new DomainError(
      "not-found",
      "O livro selecionado não está nesta estante.",
    );
}
