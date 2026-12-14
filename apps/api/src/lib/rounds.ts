import type { Match, Round } from "../types.js";

const DAY = 24 * 60 * 60_000;
/** Um jogo a mais de 6 dias da data típica da rodada foi remarcado (adiado ou antecipado). */
const RESCHEDULE_GAP = 6 * DAY;
/** A rodada continua "atual" até 1 dia depois do último jogo dela. */
const ROUND_GRACE = DAY;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export interface SeasonAnalysis {
  /** Todos os jogos, marcados com `rescheduled` quando fogem da data da rodada. */
  matches: Match[];
  rounds: Round[];
  currentRound: number | null;
}

/**
 * Descobre a situação da temporada só pelas datas dos jogos.
 *
 * Não usamos o "currentMatchday" da football-data: quando uma liga antecipa jogos
 * (ex.: La Liga joga parte da rodada 23 em dezembro por causa da Supercopa), a fonte
 * passa a dizer "rodada 23" e as rodadas desta semana somem.
 */
export function analyzeSeason(all: Match[], now: number): SeasonAnalysis {
  const byRound = new Map<number, Match[]>();
  for (const match of all) {
    if (match.round <= 0) continue;
    byRound.set(match.round, [...(byRound.get(match.round) ?? []), match]);
  }

  const rescheduled = new Map<string, NonNullable<Match["rescheduled"]>>();
  const rounds: Round[] = [...byRound.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, matches]) => {
      const typical = median(matches.map((m) => Date.parse(m.kickoff)));
      const onSchedule: number[] = [];
      for (const match of matches) {
        const kickoff = Date.parse(match.kickoff);
        if (kickoff - typical > RESCHEDULE_GAP) rescheduled.set(match.id, "postponed");
        else if (typical - kickoff > RESCHEDULE_GAP) rescheduled.set(match.id, "brought-forward");
        else onSchedule.push(kickoff);
      }
      const count = (status: Match["status"]) => matches.filter((m) => m.status === status).length;
      return {
        round,
        total: matches.length,
        finished: count("finished"),
        live: count("live"),
        scheduled: count("scheduled"),
        start: new Date(Math.min(...onSchedule)).toISOString(),
        end: new Date(Math.max(...onSchedule)).toISOString(),
      };
    });

  const current =
    rounds.find((r) => Date.parse(r.end) + ROUND_GRACE >= now)?.round ??
    (rounds.length ? rounds[rounds.length - 1].round : null);

  return {
    matches: all.map((m) => ({ ...m, rescheduled: rescheduled.get(m.id) ?? null })),
    rounds,
    currentRound: current,
  };
}

/** O que aparece na tela inicial: jogos ao vivo, a rodada atual e as vizinhas, e a próxima semana. */
export function isFeatured(match: Match, currentRound: number | null, now: number) {
  if (match.status === "live") return true;
  if (currentRound !== null && Math.abs(match.round - currentRound) <= 1) return true;
  const untilKickoff = Date.parse(match.kickoff) - now;
  return match.status === "scheduled" && untilKickoff > -DAY && untilKickoff < 7 * DAY;
}
