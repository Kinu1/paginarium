import type { Competition as Tournament } from "../../../../../shared/competition.js";
import { Injectable } from "@nestjs/common";
import type { Competition } from "../../../generated/prisma/client.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { Database } from "../../../platform/database/database.js";
import { lockOwnedBooks } from "../../../platform/database/lock-owned-books.js";
import { DomainError } from "../../../shared/domain-error.js";
import { formatOf, matches } from "../domain/bracket.js";
import type {
  ChangeBracket,
  CompetitionStore,
} from "../competition.service.js";

type Tx = Prisma.TransactionClient;
const missing = () =>
  new DomainError("not-found", "Competição não encontrada.");
const stale = () =>
  new DomainError(
    "conflict",
    "A competição mudou em outro acesso. Atualize para continuar.",
  );

function present(row: Competition): Tournament {
  const slots = row.slots as (string | null)[];
  const votes = row.votes as Record<string, string>;
  return {
    format: formatOf(slots),
    id: row.id,
    name: row.name,
    challengeId: row.challengeId,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    slots,
    votes,
    matches: matches(slots, votes),
  };
}
async function locked(tx: Tx, owner: string, id: string, revision: number) {
  const rows = await tx.$queryRaw<Competition[]>`
    SELECT * FROM "Competition" WHERE id = ${id}::uuid AND owner = ${owner} FOR UPDATE
  `;
  if (!rows.length) throw missing();
  if (rows[0].revision !== revision) throw stale();
  return present(rows[0]);
}

/** O chamador já reteve as linhas dos livros participantes; reutilizado na instância de um desafio pessoal. */
export async function insertCompetition(
  tx: Tx,
  owner: string,
  name: string,
  slots: string[],
  challengeId: string | null,
) {
  return present(
    await tx.competition.create({
      data: { owner, name, slots, votes: {}, challengeId },
    }),
  );
}

@Injectable()
export class PrismaCompetitionStore implements CompetitionStore {
  constructor(private readonly db: Database) {}

  async list(owner: string) {
    const rows = await this.db.competition.findMany({
      where: { owner },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(present);
  }
  async get(owner: string, id: string) {
    const row = await this.db.competition.findFirst({ where: { id, owner } });
    if (!row) throw missing();
    return present(row);
  }
  create(owner: string, name: string, slots: string[]) {
    return this.db.$transaction(async (tx) => {
      await lockOwnedBooks(tx, owner, slots);
      return insertCompetition(tx, owner, name, slots, null);
    });
  }

  change(
    owner: string,
    id: string,
    revision: number,
    bookIds: string[],
    apply: ChangeBracket,
  ) {
    return this.db.$transaction(async (tx) => {
      await lockOwnedBooks(tx, owner, bookIds);
      const current = await locked(tx, owner, id, revision);
      const changes = apply(current);
      if (!changes) return current;
      return present(
        await tx.competition.update({
          where: { id },
          data: { ...changes, revision: { increment: 1 } },
        }),
      );
    });
  }
}
