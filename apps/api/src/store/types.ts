import type { PredictionRecord, UserRecord } from "../types.js";

// Onde os palpites e as contas ficam guardados. Duas implementações com o mesmo contrato:
// - memória: sem DATABASE_URL (desenvolvimento, testes e o desktop com dados fictícios);
// - Postgres: com DATABASE_URL (produção), os dados sobrevivem quando a API reinicia.

export interface DuplicateQuery {
  matchId: string;
  email: string;
  userId: string | null;
  /** Palpite que está sendo editado: não conta como duplicado de si mesmo. */
  ignoreId?: string;
}

export interface PredictionsStore {
  /** Do mais novo para o mais antigo. */
  list(matchId?: string): Promise<PredictionRecord[]>;
  get(id: string): Promise<PredictionRecord | null>;
  insert(record: PredictionRecord): Promise<void>;
  update(record: PredictionRecord): Promise<void>;
  /** false quando o palpite não existia. */
  remove(id: string): Promise<boolean>;
  /** Já existe palpite da mesma pessoa (conta ou e-mail) para a mesma partida? */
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

export interface Store {
  kind: "memory" | "postgres";
  predictions: PredictionsStore;
  users: UsersStore;
  close(): Promise<void>;
}
