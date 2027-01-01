import type { GroupRecord, PredictionRecord, UserRecord } from "../types.js";

// Onde os palpites e as contas ficam guardados. Duas implementações com o mesmo contrato:
// - memória: sem DATABASE_URL (desenvolvimento, testes e o desktop com dados fictícios);
// - Postgres: com DATABASE_URL (produção), os dados sobrevivem quando a API reinicia.

export interface DuplicateQuery {
  matchId: string;
  userId: string;
  /** Palpite que está sendo editado: não conta como duplicado de si mesmo. */
  ignoreId?: string;
}

export interface PredictionsStore {
  /** Do mais novo para o mais antigo. */
  list(matchId?: string): Promise<PredictionRecord[]>;
  /** Palpites feitos com estas contas (para o ranking dos bolões). */
  listByUsers(userIds: string[]): Promise<PredictionRecord[]>;
  get(id: string): Promise<PredictionRecord | null>;
  insert(record: PredictionRecord): Promise<void>;
  update(record: PredictionRecord): Promise<void>;
  /** false quando o palpite não existia. */
  remove(id: string): Promise<boolean>;
  /** A conta já tem palpite para a mesma partida? */
  hasDuplicate(query: DuplicateQuery): Promise<boolean>;
  clear(): Promise<void>;
}

export interface GoogleProfile {
  googleSub: string;
  email: string;
  name: string;
  pictureUrl: string | null;
}

export interface UsersStore {
  /** Cria a conta no primeiro login e atualiza nome, e-mail e foto nos seguintes. */
  upsertGoogle(profile: GoogleProfile): Promise<UserRecord>;
  findById(id: string): Promise<UserRecord | null>;
  clear(): Promise<void>;
}

export interface GroupWithCount extends GroupRecord {
  memberCount: number;
}

export interface GroupsStore {
  /** Cria o bolão e já coloca o dono como membro. */
  create(group: GroupRecord): Promise<void>;
  get(id: string): Promise<GroupWithCount | null>;
  findByInviteCode(code: string): Promise<GroupWithCount | null>;
  /** Bolões de que a pessoa participa, do mais novo para o mais antigo. */
  listForUser(userId: string): Promise<GroupWithCount[]>;
  /** Não faz nada se a pessoa já for membro. */
  addMember(groupId: string, userId: string): Promise<void>;
  /** false quando a pessoa não era membro. */
  removeMember(groupId: string, userId: string): Promise<boolean>;
  isMember(groupId: string, userId: string): Promise<boolean>;
  members(groupId: string): Promise<UserRecord[]>;
  /** Troca o nome do bolão (o convite e os membros continuam os mesmos). */
  rename(id: string, name: string): Promise<void>;
  /** Apaga o bolão e a lista de membros (os palpites continuam). */
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** Placar final de um jogo encerrado. */
export interface MatchResult {
  matchId: string;
  competition: string;
  homeScore: number;
  awayScore: number;
  /** Rodada do jogo. null em placares salvos antes do ranking por rodada existir. */
  round: number | null;
}

/** Resultados guardados para o ranking não buscar na fonte, a cada vez, jogo que já acabou. */
export interface ResultsStore {
  /** Só os jogos que já estão guardados aparecem no Map. */
  getMany(matchIds: string[]): Promise<Map<string, MatchResult>>;
  /** Grava ou corrige o placar (a fonte às vezes corrige um resultado). */
  save(results: MatchResult[]): Promise<void>;
  clear(): Promise<void>;
}

export interface Store {
  kind: "memory" | "postgres";
  predictions: PredictionsStore;
  users: UsersStore;
  groups: GroupsStore;
  results: ResultsStore;
  close(): Promise<void>;
}
