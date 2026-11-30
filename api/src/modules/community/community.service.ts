import { DomainError } from "../../shared/domain-error.js";
import { draw } from "../competition/domain/bracket.js";
import type { Competition as Tournament } from "../../../../shared/competition.js";
import type {
  PersonalChallenge as Challenge,
  ChallengeRules as Rules,
  ChallengeFormat as Format,
  TemplatePage,
} from "../../../../shared/challenges.js";
import {
  assertItems,
  progressBooks,
  type Progress,
} from "./domain/challenge.js";

export interface ChallengeChange {
  current: Challenge;
  save(
    changes: { published: boolean } | { rules: Rules; progress: Progress },
  ): Promise<Challenge>;
  /** Vincula uma única competição e avança a revisão do desafio na mesma transação. */
  startTournament(name: string, slots: string[]): Promise<Tournament>;
}
export interface CommunityStore {
  mine(owner: string): Promise<Challenge[]>;
  create(owner: string, rules: Rules): Promise<Challenge>;
  catalog(
    format: Format | undefined,
    page: number,
    pageSize: number,
  ): Promise<TemplatePage>;
  copyPublished(owner: string, id: string): Promise<Challenge>;
  change<T>(
    owner: string,
    id: string,
    revision: number,
    books: string[],
    apply: (change: ChallengeChange) => Promise<T>,
  ): Promise<T>;
}

export class CommunityService {
  constructor(
    private readonly store: CommunityStore,
    private readonly pickIndex: (bound: number) => number,
  ) {}
  mine(owner: string) {
    return this.store.mine(owner);
  }
  create(owner: string, rules: Rules) {
    assertItems(rules);
    return this.store.create(owner, rules);
  }
  catalog(format: Format | undefined, page: number, pageSize: number) {
    return this.store.catalog(format, page, pageSize);
  }
  copy(owner: string, id: string) {
    return this.store.copyPublished(owner, id);
  }
  async edit(
    owner: string,
    id: string,
    revision: number,
    rules: Rules,
    progress: Progress,
  ) {
    assertItems(rules);
    const books = progressBooks(rules, progress);
    return this.store.change(owner, id, revision, books, async (change) => {
      if (change.current.rules.format !== rules.format)
        throw new DomainError(
          "invalid",
          "Crie um novo desafio para trocar o formato.",
        );
      return change.save({ rules, progress });
    });
  }
  publication(owner: string, id: string, revision: number, published: boolean) {
    return this.store.change(owner, id, revision, [], async (change) =>
      change.current.published === published
        ? change.current
        : change.save({ published }),
    );
  }
  startCompetition(owner: string, id: string, revision: number, ids: string[]) {
    return this.store.change(owner, id, revision, ids, async (change) => {
      if (change.current.rules.format !== "competition")
        throw new DomainError("invalid", "Este desafio usa outro formato.");
      return change.startTournament(
        change.current.rules.name,
        draw(ids, this.pickIndex),
      );
    });
  }
}
