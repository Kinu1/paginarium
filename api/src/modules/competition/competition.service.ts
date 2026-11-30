import type { Competition as Tournament } from "../../../../shared/competition.js";
import {
  draw,
  replaceSlot,
  vote,
  type Slots,
  type Votes,
} from "./domain/bracket.js";

export type ChangeBracket = (
  current: Tournament,
) => { slots?: Slots; votes?: Votes } | null;

export interface CompetitionStore {
  list(owner: string): Promise<Tournament[]>;
  get(owner: string, id: string): Promise<Tournament>;
  create(owner: string, name: string, slots: string[]): Promise<Tournament>;
  /** Resolve a revisão e os vínculos da estante antes de aplicar a mudança na mesma transação. */
  change(
    owner: string,
    id: string,
    revision: number,
    bookIds: string[],
    apply: ChangeBracket,
  ): Promise<Tournament>;
}

export class CompetitionService {
  constructor(
    private readonly store: CompetitionStore,
    private readonly pickIndex: (bound: number) => number,
  ) {}
  list(owner: string) {
    return this.store.list(owner);
  }
  get(owner: string, id: string) {
    return this.store.get(owner, id);
  }
  create(owner: string, name: string, ids: string[]) {
    return this.store.create(owner, name, draw(ids, this.pickIndex));
  }
  choose(
    owner: string,
    id: string,
    revision: number,
    matchId: string,
    winnerId: string,
  ) {
    return this.store.change(owner, id, revision, [], (current) => {
      const votes = vote(current.slots, current.votes, matchId, winnerId);
      return votes === current.votes ? null : { votes };
    });
  }
  replace(
    owner: string,
    id: string,
    revision: number,
    slot: number,
    bookId: string,
  ) {
    return this.store.change(owner, id, revision, [bookId], (current) => ({
      slots: replaceSlot(current.slots, slot, bookId),
    }));
  }
}
