import { describe, expect, it } from "vitest";
import type { Match, MatchStatus } from "../types.js";
import { createMockSource } from "../sources/mock.js";
import { analyzeSeason, isFeatured } from "./rounds.js";

const team = (id: string) => ({ id, name: id, shortName: id.slice(0, 3).toUpperCase(), crest: null });

function m(id: string, round: number, kickoff: string, status: MatchStatus = "scheduled"): Match {
  const done = status === "finished";
  return {
    id,
    competition: "PD",
    round,
    homeTeam: team(`casa-${id}`),
    awayTeam: team(`fora-${id}`),
    homeScore: done ? 1 : null,
    awayScore: done ? 0 : null,
    status,
    minute: null,
    kickoff,
    venue: "",
  };
}

const NOW = Date.parse("2026-12-14T12:00:00Z");

describe("rodadas calculadas pelas datas", () => {
  // Caso real (La Liga, dez/2026): parte da rodada 23 foi antecipada para dezembro,
  // e a football-data passou a dizer "rodada atual = 23".
  const laLiga = [
    m("a", 16, "2026-12-12T15:00:00Z", "finished"),
    m("b", 16, "2026-12-13T15:00:00Z", "finished"),
    m("c", 16, "2026-12-14T20:00:00Z"),
    m("d", 17, "2026-12-19T15:00:00Z"),
    m("e", 17, "2026-12-20T15:00:00Z"),
    m("f", 23, "2026-12-02T20:00:00Z", "finished"),
    m("g", 23, "2027-02-07T15:00:00Z"),
    m("h", 23, "2027-02-07T17:00:00Z"),
    m("i", 23, "2027-02-08T20:00:00Z"),
  ];

  it("a rodada atual é a desta semana, não a que teve jogos antecipados", () => {
    expect(analyzeSeason(laLiga, NOW).currentRound).toBe(16);
  });

  it("marca antecipados e adiados; jogo de segunda que fecha a rodada não é adiado", () => {
    const { matches } = analyzeSeason(laLiga, NOW);
    const flag = (id: string) => matches.find((x) => x.id === id)?.rescheduled;
    expect(flag("f")).toBe("brought-forward");
    expect(flag("c")).toBeNull();
    expect(flag("g")).toBeNull();

    const withPostponed = analyzeSeason([...laLiga, m("x", 16, "2027-01-20T20:00:00Z")], NOW);
    expect(withPostponed.matches.find((x) => x.id === "x")?.rescheduled).toBe("postponed");
  });

  it("resumo de cada rodada ignora jogos remarcados nas datas", () => {
    const r23 = analyzeSeason(laLiga, NOW).rounds.find((r) => r.round === 23)!;
    expect(r23).toMatchObject({ total: 4, finished: 1, scheduled: 3 });
    expect(r23.start.slice(0, 10)).toBe("2027-02-07");
  });

  it("a rodada só deixa de ser atual 1 dia depois do último jogo dela", () => {
    const tuesday = Date.parse("2026-12-15T12:00:00Z");
    const wednesday = Date.parse("2026-12-16T12:00:00Z");
    expect(analyzeSeason(laLiga, tuesday).currentRound).toBe(16);
    expect(analyzeSeason(laLiga, wednesday).currentRound).toBe(17);
  });

  it("temporada encerrada: atual é a última rodada", () => {
    const ended = [m("a", 37, "2026-12-01T20:00:00Z", "finished"), m("b", 38, "2026-12-07T20:00:00Z", "finished")];
    expect(analyzeSeason(ended, NOW).currentRound).toBe(38);
  });

  it("destaques: rodada atual ± 1 e jogos da próxima semana", () => {
    const { matches, currentRound } = analyzeSeason(laLiga, NOW);
    const featured = matches.filter((x) => isFeatured(x, currentRound, NOW)).map((x) => x.id);
    expect(featured.sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("mock: rodadas acompanham o relógio", () => {
  const DAY = 24 * 60 * 60_000;
  const roundAt = async (days: number) => {
    const source = createMockSource({ now: () => Date.now() + days * DAY });
    return analyzeSeason(await source.listMatches("BSA"), Date.now() + days * DAY).currentRound;
  };

  it("começa na rodada 33 e avança uma por semana", async () => {
    expect(await roundAt(0)).toBe(33);
    expect(await roundAt(7)).toBe(34);
  });
});
