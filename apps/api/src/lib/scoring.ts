import type { Match } from "../types.js";

// Regra do bolão: placar exato vale 3 pontos; acertar só o resultado
// (quem venceu, ou que deu empate) vale 1; errar vale 0.
export const POINTS = { exact: 3, outcome: 1, miss: 0 } as const;

export type ScoreKind = "exact" | "outcome" | "miss";

interface Guess {
  homeGoals: number;
  awayGoals: number;
}

/** Que tipo de acerto foi o palpite, ou null enquanto o jogo não terminou. */
export function scoreKind(guess: Guess, match: Match): ScoreKind | null {
  if (match.status !== "finished" || match.homeScore === null || match.awayScore === null) return null;
  if (guess.homeGoals === match.homeScore && guess.awayGoals === match.awayScore) return "exact";
  const outcome = (home: number, away: number) => Math.sign(home - away);
  return outcome(guess.homeGoals, guess.awayGoals) === outcome(match.homeScore, match.awayScore)
    ? "outcome"
    : "miss";
}

/** Pontos do palpite, ou null enquanto o jogo não terminou. */
export function scorePrediction(guess: Guess, match: Match): number | null {
  const kind = scoreKind(guess, match);
  return kind === null ? null : POINTS[kind];
}
