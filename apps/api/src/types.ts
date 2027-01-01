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

/** Resumo de uma rodada. start/end ignoram jogos remarcados. */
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

export interface DataSourceInfo {
  name: "mock" | "football-data";
  attribution: string;
  providers: Array<{ name: string; url: string }>;
  fallback: boolean;
}

export interface PredictionRecord {
  id: string;
  /** Conta que fez o palpite; null nos palpites antigos, feitos só com nome e e-mail. */
  userId: string | null;
  name: string;
  email: string;
  matchId: string;
  homeGoals: number;
  awayGoals: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

// O que a API devolve: o e-mail completo nunca sai do servidor, só a versão mascarada.
export interface Prediction extends Omit<PredictionRecord, "email" | "userId"> {
  emailMasked: string;
  match: Match;
  /** true quando o palpite está ligado a uma conta Google. */
  fromAccount: boolean;
  /** true quando quem fez a requisição é o dono do palpite. */
  mine: boolean;
  /** Pontos no bolão (3 placar exato, 1 resultado, 0 erro), ou null se o jogo não terminou. */
  points: number | null;
}

export interface UserRecord {
  id: string;
  googleSub: string;
  email: string;
  name: string;
  pictureUrl: string | null;
  createdAt: string;
}

/** O que a API devolve sobre a conta logada. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  pictureUrl: string | null;
}

/** Um bolão: grupo de amigos que disputam um campeonato. */
export interface GroupRecord {
  id: string;
  name: string;
  /** Código do link de convite. */
  inviteCode: string;
  ownerId: string;
  /** Campeonato do bolão (ex.: BSA): só os palpites dele contam no ranking. */
  competition: string;
  createdAt: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  inviteCode: string;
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
  /** Quantos placares exatos (3 pontos). */
  exact: number;
  /** Quantos acertos só de resultado (1 ponto). */
  outcome: number;
  /** Palpites em jogos que já terminaram. */
  scored: number;
  isMe: boolean;
}

/** Pontos de uma rodada só (ex.: quem fez mais pontos na rodada 19). */
export interface RoundRanking {
  round: number;
  ranking: RankingEntry[];
}

export interface GroupDetail extends GroupSummary {
  /** Ranking geral: todos os jogos encerrados. */
  ranking: RankingEntry[];
  /** Rodadas com pelo menos um jogo palpitado já encerrado, da mais recente para a mais antiga. */
  rounds: RoundRanking[];
}

/** O que alguém vê no link de convite, antes de entrar. */
export interface GroupInvite {
  name: string;
  competition: string;
  memberCount: number;
  alreadyMember: boolean;
}
