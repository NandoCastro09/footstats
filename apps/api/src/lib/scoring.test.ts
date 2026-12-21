import { describe, expect, it } from "vitest";
import type { Match } from "../types.js";
import { scoreKind, scorePrediction } from "./scoring.js";

const match = (homeScore: number | null, awayScore: number | null, status: Match["status"] = "finished") =>
  ({ status, homeScore, awayScore }) as Match;

const guess = (homeGoals: number, awayGoals: number) => ({ homeGoals, awayGoals });

describe("pontuação do bolão", () => {
  it("placar exato vale 3", () => {
    expect(scorePrediction(guess(2, 1), match(2, 1))).toBe(3);
    expect(scorePrediction(guess(0, 0), match(0, 0))).toBe(3);
  });

  it("acertar só quem venceu vale 1", () => {
    expect(scorePrediction(guess(1, 0), match(3, 1))).toBe(1);
    expect(scorePrediction(guess(0, 2), match(1, 4))).toBe(1);
  });

  it("acertar o empate com outro placar vale 1", () => {
    expect(scorePrediction(guess(1, 1), match(2, 2))).toBe(1);
  });

  it("errar o resultado vale 0", () => {
    expect(scorePrediction(guess(2, 0), match(0, 1))).toBe(0);
    expect(scorePrediction(guess(1, 1), match(1, 0))).toBe(0);
    expect(scoreKind(guess(2, 0), match(0, 1))).toBe("miss");
  });

  it("jogo que não terminou ainda não tem pontos", () => {
    expect(scorePrediction(guess(1, 0), match(1, 0, "live"))).toBeNull();
    expect(scorePrediction(guess(1, 0), match(null, null, "scheduled"))).toBeNull();
    expect(scorePrediction(guess(1, 0), match(null, null))).toBeNull();
  });
});
