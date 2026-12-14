import type { MatchStatus } from "../types.js";
import { createRandom, poisson, type Random } from "../lib/random.js";
import { teams, teamsById, type TeamRecord } from "./teams.js";

/** Rodada "atual" no momento em que a API sobe. Depois o relógio avança sozinho. */
export const CURRENT_ROUND = 33;
export const TOTAL_ROUNDS = 38;

/** Calendário fixo de um jogo: times, horário e em que minutos sairão os gols. */
export interface MatchFixture {
  id: string;
  round: number;
  homeId: string;
  awayId: string;
  kickoff: Date;
  goals: { home: number[]; away: number[] };
}

/** O jogo num instante: situação, minuto e placar calculados a partir do relógio. */
export interface MatchRecord extends MatchFixture {
  homeScore: number | null;
  awayScore: number | null;
  status: MatchStatus;
  minute: number | null;
}

// Linha do tempo real de uma partida (minutos desde o apito inicial):
// 1º tempo 0–47 (com acréscimos) · intervalo 47–62 · 2º tempo 62–112 · encerrada depois de 112.
const FIRST_HALF_END = 47;
const SECOND_HALF_START = 62;
const FULL_TIME = 112;

/** Minutos de relógio desde o início necessários para o jogo estar no minuto `gameMinute`. */
function elapsedFor(gameMinute: number) {
  return gameMinute <= 45 ? gameMinute : gameMinute - 45 + SECOND_HALF_START;
}

function gameMinuteAt(elapsed: number) {
  if (elapsed < FIRST_HALF_END) return Math.min(45, Math.max(1, Math.ceil(elapsed)));
  if (elapsed < SECOND_HALF_START) return 45; // intervalo
  return Math.min(90, 45 + Math.max(1, Math.ceil(elapsed - SECOND_HALF_START)));
}

export function recordAt(fixture: MatchFixture, now: number = Date.now()): MatchRecord {
  const elapsed = (now - fixture.kickoff.getTime()) / 60_000;
  if (elapsed < 0) {
    return { ...fixture, status: "scheduled", minute: null, homeScore: null, awayScore: null };
  }
  const finished = elapsed >= FULL_TIME;
  const minute = finished ? 90 : gameMinuteAt(elapsed);
  const scored = (list: number[]) => list.filter((m) => m <= minute).length;
  return {
    ...fixture,
    status: finished ? "finished" : "live",
    minute: finished ? null : minute,
    homeScore: scored(fixture.goals.home),
    awayScore: scored(fixture.goals.away),
  };
}

function buildRounds(ids: string[]): Array<Array<[string, string]>> {
  const list = [...ids];
  const n = list.length;
  const firstLeg: Array<Array<[string, string]>> = [];

  for (let round = 0; round < n - 1; round++) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      pairs.push((round + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    firstLeg.push(pairs);
    list.splice(1, 0, list.pop()!);
  }

  const secondLeg = firstLeg.map((pairs) =>
    pairs.map(([home, away]) => [away, home] as [string, string])
  );
  return [...firstLeg, ...secondLeg];
}

function expectedGoals(attack: TeamRecord, defense: TeamRecord, home: boolean) {
  const base = home ? 1.45 : 1.1;
  return base * (attack.strength / defense.strength);
}

const SP_OFFSET_HOURS = 3;

function atSaoPaulo(now: Date, dayOffset: number, hour: number, minute = 0) {
  const sp = new Date(now.getTime() - SP_OFFSET_HOURS * 3_600_000);
  return new Date(
    Date.UTC(
      sp.getUTCFullYear(),
      sp.getUTCMonth(),
      sp.getUTCDate() + dayOffset,
      hour + SP_OFFSET_HOURS,
      minute
    )
  );
}

const slots: Array<[number, number, number]> = [
  [0, 16, 0], [0, 18, 30], [0, 21, 0],
  [1, 16, 0], [1, 16, 0], [1, 18, 30], [1, 18, 30], [1, 20, 30],
  [2, 20, 0], [2, 21, 30],
];

const LIVE_MINUTES = [23, 58, 81];

/** Sorteia o resultado final e o minuto de cada gol (sempre o mesmo, pela semente fixa). */
function simulateGoals(random: Random, home: TeamRecord, away: TeamRecord) {
  const minutes = (count: number) =>
    Array.from({ length: count }, () => 1 + Math.floor(random() * 90)).sort((a, b) => a - b);
  return {
    home: minutes(poisson(random, expectedGoals(home, away, true))),
    away: minutes(poisson(random, expectedGoals(away, home, false))),
  };
}

/**
 * Monta o calendário inteiro uma vez. Rodadas anteriores à atual ficam no passado (encerradas),
 * os 3 primeiros jogos da rodada atual começam já em andamento, e o resto fica no futuro.
 * A situação de cada jogo NÃO é guardada aqui: recordAt() calcula a cada consulta, então os
 * jogos começam, terminam e entram na classificação conforme o tempo passa.
 */
export function buildSeason(now = new Date()): MatchFixture[] {
  const random = createRandom(2026);
  const rounds = buildRounds(teams.map((team) => team.id));
  const fixtures: MatchFixture[] = [];

  rounds.forEach((pairs, roundIndex) => {
    const round = roundIndex + 1;
    const baseDay = (round - CURRENT_ROUND) * 7;

    pairs.forEach(([homeId, awayId], index) => {
      const [day, hour, minute] = slots[index];
      const liveMinute = round === CURRENT_ROUND ? LIVE_MINUTES[index] : undefined;
      fixtures.push({
        id: `r${round}-${index + 1}`,
        round,
        homeId,
        awayId,
        kickoff:
          liveMinute !== undefined
            ? new Date(now.getTime() - elapsedFor(liveMinute) * 60_000)
            : atSaoPaulo(now, baseDay + day, hour, minute),
        goals: simulateGoals(random, teamsById.get(homeId)!, teamsById.get(awayId)!),
      });
    });
  });

  return fixtures;
}

export const season = buildSeason();
export const seasonById = new Map(season.map((fixture) => [fixture.id, fixture]));
