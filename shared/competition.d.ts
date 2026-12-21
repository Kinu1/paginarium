export type CompetitionRound =
  | "first12"
  | "last6"
  | "preliminary"
  | "last16"
  | "quarter"
  | "semi"
  | "final";
export interface CompetitionMatch {
  id: string;
  round: CompetitionRound;
  left: string | null;
  right: string | null;
  /** Terceiro finalista somente no formato manual de 12 livros. */
  third?: string | null;
  winner: string | null;
}
export type CompetitionFormat = "manual12" | "legacy22";
export interface Competition {
  format: CompetitionFormat;
  id: string;
  name: string;
  challengeId: string | null;
  revision: number;
  createdAt: string;
  slots: (string | null)[];
  votes: Record<string, string>;
  matches: CompetitionMatch[];
}
