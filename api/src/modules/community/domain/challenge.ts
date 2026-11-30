import type {
  ChallengeFormat as Format,
  ChallengeRules as Rules,
} from "../../../../../shared/challenges.js";
import { DomainError } from "../../../shared/domain-error.js";

export const challengeFormats = [
  "list",
  "bingo",
  "alphabet",
  "rainbow",
  "competition",
] as const;
export type Progress = Record<string, string>;

const fixed: Record<Exclude<Format, "list">, string[]> = {
  bingo: Array.from({ length: 25 }, (_, i) => String(i)).filter(
    (k) => k !== "12",
  ),
  alphabet: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
  rainbow: [
    "Vermelho",
    "Laranja",
    "Amarelo",
    "Verde",
    "Azul",
    "Anil",
    "Violeta",
  ],
  competition: [],
};
export function itemProblem(rules: Rules): string | undefined {
  const keys = new Set(rules.items.map((item) => item.key));
  if (keys.size !== rules.items.length)
    return "Dê uma chave diferente a cada item.";
  if (rules.format === "list")
    return keys.size ? undefined : "Inclua pelo menos uma meta na lista.";
  const expected = fixed[rules.format];
  if (keys.size !== expected.length || expected.some((key) => !keys.has(key))) {
    return "Os itens devem corresponder às posições deste formato.";
  }
}
export function assertItems(rules: Rules) {
  const error = itemProblem(rules);
  if (error) throw new DomainError("invalid", error);
}
export function progressBooks(rules: Rules, progress: Progress) {
  const valid = new Set(rules.items.map((item) => item.key));
  if (Object.keys(progress).some((key) => !valid.has(key)))
    throw new DomainError(
      "invalid",
      "O progresso aponta para um item fora das regras do desafio.",
    );
  return [...new Set(Object.values(progress).filter((value) => value !== "*"))];
}
