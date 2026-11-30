import type {
  PersonalChallenge as Challenge,
  ChallengeRules as Rules,
  ChallengeFormat as Format,
} from "../../../../../shared/challenges.js";
import { Injectable } from "@nestjs/common";
import type {
  PersonalChallenge,
  Prisma,
} from "../../../generated/prisma/client.js";
import { Database } from "../../../platform/database/database.js";
import { lockOwnedBooks } from "../../../platform/database/lock-owned-books.js";
import { DomainError } from "../../../shared/domain-error.js";
import { insertCompetition } from "../../competition/persistence/prisma-competition.store.js";
import type { Progress } from "../domain/challenge.js";
import type { ChallengeChange, CommunityStore } from "../community.service.js";

type Tx = Prisma.TransactionClient;
const missing = () => new DomainError("not-found", "Desafio não encontrado.");
const stale = () =>
  new DomainError(
    "conflict",
    "O desafio mudou em outro acesso. Atualize para continuar.",
  );
function personal(row: PersonalChallenge): Challenge {
  return {
    id: row.id,
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    published: row.published,
    rules: row.rules as unknown as Rules,
    progress: row.progress as Progress,
  };
}
async function locked(tx: Tx, owner: string, id: string, revision: number) {
  const rows = await tx.$queryRaw<PersonalChallenge[]>`
    SELECT * FROM "PersonalChallenge" WHERE owner = ${owner} AND id = ${id}::uuid FOR UPDATE
  `;
  if (!rows.length) throw missing();
  if (rows[0].revision !== revision) throw stale();
  return rows[0];
}

@Injectable()
export class PrismaCommunityStore implements CommunityStore {
  constructor(private readonly db: Database) {}
  async mine(owner: string) {
    const rows = await this.db.personalChallenge.findMany({
      where: { owner },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(personal);
  }
  async create(owner: string, rules: Rules) {
    return personal(
      await this.db.personalChallenge.create({
        data: {
          owner,
          format: rules.format,
          rules: { ...rules },
          progress: {},
        },
      }),
    );
  }
  async catalog(format: Format | undefined, page: number, pageSize: number) {
    const where = { published: true, format };
    const [items, total] = await this.db.$transaction(
      [
        this.db.personalChallenge.findMany({
          where,
          select: { id: true, rules: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.db.personalChallenge.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return {
      items: items.map((item) => ({
        id: item.id,
        rules: item.rules as unknown as Rules,
      })),
      total,
      page,
      pageSize,
    };
  }
  copyPublished(owner: string, id: string) {
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ rules: Rules }[]>`
        SELECT rules FROM "PersonalChallenge" WHERE id = ${id}::uuid AND published = true FOR SHARE
      `;
      if (!rows.length)
        throw new DomainError("not-found", "Modelo não disponível.");
      const rules = rows[0].rules;
      return personal(
        await tx.personalChallenge.create({
          data: {
            owner,
            format: rules.format,
            rules: { ...rules },
            progress: {},
          },
        }),
      );
    });
  }
  change<T>(
    owner: string,
    id: string,
    revision: number,
    books: string[],
    apply: (change: ChallengeChange) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await lockOwnedBooks(tx, owner, books);
      const current = personal(await locked(tx, owner, id, revision));
      return apply({
        current,
        save: async (changes) =>
          personal(
            await tx.personalChallenge.update({
              where: { id },
              data: {
                ...("rules" in changes
                  ? { rules: { ...changes.rules }, progress: changes.progress }
                  : changes),
                revision: { increment: 1 },
              },
            }),
          ),
        startTournament: async (name, slots) => {
          if (await tx.competition.count({ where: { owner, challengeId: id } }))
            throw new DomainError(
              "conflict",
              "Esta participação já tem uma competição.",
            );
          const tournament = await insertCompetition(
            tx,
            owner,
            name,
            slots,
            id,
          );
          await tx.personalChallenge.update({
            where: { id },
            data: { revision: { increment: 1 } },
          });
          return tournament;
        },
      });
    });
  }
}
