import type { CompetitionRound as Round, CompetitionFormat, CompetitionMatch } from "../../../../../shared/competition.js";
import { DomainError } from "../../../shared/domain-error.js";

type Source = number | string;
type Pair = { id: string; round: Round; left: Source; right: Source; third?: Source };

function makePairs(
  count: number,
  round: Round,
  prefix: string,
  participants: Source[],
): Pair[] {
  return Array.from({ length: count }, (_, i) => ({
    id: prefix + (i + 1),
    round,
    left: participants[i * 2],
    right: participants[i * 2 + 1],
  }));
}
const preliminaries = makePairs(
  6,
  "preliminary",
  "P",
  Array.from({ length: 12 }, (_, i) => i),
);
const qualifiers: Source[] = preliminaries.flatMap((p, i) => [12 + i, p.id]);
qualifiers.push(18, 19, 20, 21);
const last16 = makePairs(8, "last16", "O", qualifiers);
const quarters = makePairs(
  4,
  "quarter",
  "Q",
  last16.map((p) => p.id),
);
const semis = makePairs(
  2,
  "semi",
  "S",
  quarters.map((p) => p.id),
);
const final = makePairs(
  1,
  "final",
  "F",
  semis.map((p) => p.id),
);
export const pairs = [
  ...preliminaries,
  ...last16,
  ...quarters,
  ...semis,
  ...final,
];
export type Votes = Record<string, string>;
export type Slots = (string | null)[];

// O comprimento é imutável: excluir um livro apenas esvazia sua posição.
// Assim os torneios existentes mantêm exatamente suas vagas, confrontos e votos.
const first12 = makePairs(6, "first12", "A", Array.from({ length: 12 }, (_, i) => i));
const last6 = makePairs(3, "last6", "B", first12.map((m) => m.id));
const manual: Pair[] = [
  ...first12, ...last6,
  { id: "F1", round: "final", left: last6[0].id, right: last6[1].id, third: last6[2].id },
];
export function formatOf(slots: Slots): CompetitionFormat {
  if (slots.length === 12) return "manual12";
  if (slots.length === 22) return "legacy22";
  throw new DomainError("invalid", "Formato da competição não reconhecido.");
}
function schedule(slots: Slots) {
  return formatOf(slots) === "manual12" ? manual : pairs;
}
export function orderedSlots(ids: string[]): string[] {
  if (ids.length !== 12 || new Set(ids).size !== 12)
    throw new DomainError("invalid", "Escolha 12 livros diferentes, um por posição.");
  return [...ids];
}

export function matches(slots: Slots, votes: Votes): CompetitionMatch[] {
  const winners = new Map<string, string | null>();
  const participant = (source: Source): string | null =>
    typeof source === "number" ? (slots[source] ?? null) : (winners.get(source) ?? null);
  return schedule(slots).map((match) => {
    const left = participant(match.left);
    const right = participant(match.right);
    const third = match.third === undefined ? undefined : participant(match.third);
    const choices = third === undefined ? [left, right] : [left, right, third];
    const voted = votes[match.id];
    const winner = choices.every(Boolean) && choices.includes(voted) ? voted : null;
    winners.set(match.id, winner);
    return { id: match.id, round: match.round, left, right, ...(third !== undefined && { third }), winner };
  });
}

export function invalidate(slots: Slots, source: Source, votes: Votes) {
  const next = { ...votes };
  // Cada confronto tem uma única próxima etapa; só esse caminho perde a decisão.
  for (const match of schedule(slots)) {
    if (match.left !== source && match.right !== source && match.third !== source) continue;
    delete next[match.id];
    source = match.id;
  }
  return next;
}

export function vote(slots: Slots, votes: Votes, matchId: string, winnerId: string) {
  if (slots.includes(null))
    throw new DomainError("conflict", "Reponha as vagas antes de votar.");
  const match = matches(slots, votes).find((m) => m.id === matchId);
  if (!match) throw new DomainError("invalid", "Confronto fora desta competição.");
  const choices = match.third === undefined ? [match.left, match.right] : [match.left, match.right, match.third];
  if (!choices.every(Boolean) || !choices.includes(winnerId))
    throw new DomainError("invalid", "Escolha um participante deste confronto após definir todas as suas vagas.");
  if (match.winner === winnerId) return votes;
  return { ...invalidate(slots, matchId, votes), [matchId]: winnerId };
}

export function replaceSlot(slots: Slots, slot: number, bookId: string): Slots {
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length)
    throw new DomainError("invalid", "Posição fora desta competição.");
  if (slots[slot] !== null)
    throw new DomainError("conflict", "A vaga já está ocupada.");
  if (slots.includes(bookId))
    throw new DomainError("invalid", "O livro já participa desta competição.");
  return slots.map((value, index) => (index === slot ? bookId : value));
}
