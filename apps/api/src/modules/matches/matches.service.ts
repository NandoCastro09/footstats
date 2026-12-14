import type { Match, MatchDetails, MatchStatus, RoundsSummary } from "../../types.js";
import { analyzeSeason, isFeatured } from "../../lib/rounds.js";
import type { DataSource } from "../../sources/types.js";
import { notFound } from "../../lib/errors.js";
import { normalize } from "../../lib/text.js";
import type { MatchesQuery } from "./matches.schemas.js";

const statusOrder: Record<MatchStatus, number> = { live: 0, scheduled: 1, finished: 2 };

/** Rodadas da temporada e qual é a atual (calculada pelas datas, ver lib/rounds.ts). */
export async function listRounds(source: DataSource, competition: string): Promise<RoundsSummary> {
  const { rounds, currentRound } = analyzeSeason(await source.listMatches(competition), Date.now());
  return { currentRound, rounds };
}

export async function listMatches(
  source: DataSource,
  competition: string,
  { status, search, round }: MatchesQuery
): Promise<Match[]> {
  const term = search ? normalize(search) : "";
  const now = Date.now();
  const season = analyzeSeason(await source.listMatches(competition), now);
  // Com ?round=N: a rodada inteira. Sem: os destaques (ao vivo, rodada atual ± 1, próxima semana).
  const matches =
    round !== undefined
      ? season.matches.filter((match) => match.round === round)
      : season.matches.filter((match) => isFeatured(match, season.currentRound, now));

  return matches
    .filter((match) => !status || match.status === status)
    .filter((match) => {
      if (!term) return true;
      const { homeTeam, awayTeam } = match;
      return [homeTeam.name, homeTeam.shortName, awayTeam.name, awayTeam.shortName].some(
        (value) => normalize(value).includes(term)
      );
    })
    .sort((a, b) => {
      // Rodada escolhida: ordem do calendário. Destaques: ao vivo, próximos, depois resultados.
      if (round !== undefined) return Date.parse(a.kickoff) - Date.parse(b.kickoff);
      const byStatus = statusOrder[a.status] - statusOrder[b.status];
      if (byStatus !== 0) return byStatus;
      const byDate = Date.parse(a.kickoff) - Date.parse(b.kickoff);
      return a.status === "finished" ? -byDate : byDate;
    });
}

export async function getMatch(source: DataSource, id: string): Promise<Match> {
  const match = await source.findMatch(id);
  if (!match) throw notFound(`Partida "${id}" não encontrada.`);
  return match;
}

export async function getMatchDetails(source: DataSource, id: string): Promise<MatchDetails> {
  const details = await source.getMatchDetails(id);
  if (!details) throw notFound(`Partida "${id}" não encontrada.`);
  return details;
}
