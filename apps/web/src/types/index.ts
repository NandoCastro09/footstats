export type MatchStatus = "live" | "finished" | "scheduled";

export interface Competition {
  code: string;
  name: string;
  country: string;
  emblem: string;
  season: string;
}

export interface TeamSummary {
  id: string;
  name: string;
  shortName: string;
  crest: string | null;
}

export interface Match {
  id: string;
  competition: string;
  round: number;
  homeTeam: TeamSummary;
  awayTeam: TeamSummary;
  homeScore: number | null;
  awayScore: number | null;
  status: MatchStatus;
  minute: number | null;
  kickoff: string;
  venue: string;
  /** Jogo fora da data da sua rodada: adiado (depois) ou antecipado (antes). */
  rescheduled?: "postponed" | "brought-forward" | null;
}

/** Resumo de uma rodada (GET /api/rounds). start/end ignoram jogos remarcados. */
export interface Round {
  round: number;
  total: number;
  finished: number;
  live: number;
  scheduled: number;
  start: string;
  end: string;
}

export interface RoundsSummary {
  currentRound: number | null;
  rounds: Round[];
}

export type LineupPosition = "G" | "D" | "M" | "F";

export interface LineupPlayer {
  id: string;
  name: string;
  number: number | null;
  position: LineupPosition | null;
  grid: string | null;
  rating: number | null;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  photo: string | null;
}

export interface TeamLineup {
  formation: string | null;
  coach: string | null;
  startXI: LineupPlayer[];
  substitutes: LineupPlayer[];
}

export type MatchEventType =
  | "goal"
  | "own-goal"
  | "penalty"
  | "missed-penalty"
  | "yellow-card"
  | "red-card"
  | "substitution"
  | "var";

export interface MatchEvent {
  minute: number;
  extra: number | null;
  side: "home" | "away";
  type: MatchEventType;
  player: string | null;
  related: string | null;
}

export interface MatchStat {
  key: string;
  label: string;
  home: number | null;
  away: number | null;
  format: "number" | "percent" | "decimal";
}

export interface MatchDetails {
  match: Match;
  phase: string | null;
  extraMinute: number | null;
  halfTime: { home: number; away: number } | null;
  referee: string | null;
  statistics: MatchStat[];
  lineups: { home: TeamLineup; away: TeamLineup } | null;
  events: MatchEvent[];
  detailed: boolean;
}

export type FormResult = "W" | "D" | "L";

export interface Standing {
  position: number;
  team: TeamSummary;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: FormResult[];
}

export type PlayerPosition = "Goleiro" | "Defensor" | "Meio-campo" | "Atacante";

export interface Player {
  id: string;
  name: string;
  number: number | null;
  position: PlayerPosition | null;
  nationality: string;
  age: number | null;
  goals: number | null;
  assists: number | null;
  yellowCards: number | null;
  injured: boolean;
  photo: string | null;
}

export interface Coach {
  name: string;
  photo: string | null;
  nationality: string | null;
  age: number | null;
}

export interface Scorer {
  player: { id: string; name: string; nationality: string };
  team: TeamSummary;
  goals: number;
  assists: number | null;
  penalties: number | null;
  playedMatches: number | null;
}

export interface Team extends TeamSummary {
  fullName: string;
  competition: string | null;
  city: string;
  stadium: string;
  founded: number | null;
  coach: Coach | null;
  standing: Standing | null;
  squad: Player[];
}

export interface Prediction {
  id: string;
  name: string;
  /** A API nunca devolve o e-mail completo, só algo como "an•••@example.com". */
  emailMasked: string;
  matchId: string;
  homeGoals: number;
  awayGoals: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  match: Match;
  /** Feito com conta Google (APIs antigas não mandam este campo). */
  fromAccount?: boolean;
  /** Feito pela conta logada: só nesse caso dá para editar ou excluir um palpite com conta. */
  mine?: boolean;
  /** Pontos no bolão (3 placar exato, 1 resultado, 0 erro); null enquanto o jogo não terminou. */
  points?: number | null;
}

/** Conta logada, como a API devolve. */
export interface User {
  id: string;
  email: string;
  name: string;
  pictureUrl: string | null;
}

export interface DataSourceInfo {
  name: "mock" | "football-data";
  attribution: string;
  providers: Array<{ name: string; url: string }>;
  fallback: boolean;
}

/** O que se envia para criar ou editar um palpite (nome e e-mail vêm da conta Google). */
export type PredictionInput = Pick<Prediction, "matchId" | "homeGoals" | "awayGoals" | "comment">;

export interface ApiErrorBody {
  error: string;
  message: string;
  details?: Record<string, string>;
}

/** Um bolão de que a pessoa participa. */
export interface GroupSummary {
  id: string;
  name: string;
  inviteCode: string;
  /** Código do campeonato (ex.: BSA). */
  competition: string;
  memberCount: number;
  isOwner: boolean;
  createdAt: string;
}

export interface RankingEntry {
  position: number;
  userId: string;
  name: string;
  pictureUrl: string | null;
  points: number;
  exact: number;
  outcome: number;
  scored: number;
  isMe: boolean;
}

/** Ranking de uma rodada só. */
export interface RoundRanking {
  round: number;
  ranking: RankingEntry[];
}

export interface GroupDetail extends GroupSummary {
  /** Ranking geral: todos os jogos encerrados. */
  ranking: RankingEntry[];
  /** Rodadas com jogo palpitado já encerrado, da mais recente para a mais antiga. Pode faltar numa API antiga. */
  rounds?: RoundRanking[];
}

/** O que o link de convite mostra antes de entrar. */
export interface GroupInvite {
  name: string;
  competition: string;
  memberCount: number;
  alreadyMember: boolean;
}

export interface GroupInput {
  name: string;
  competition: string;
}
