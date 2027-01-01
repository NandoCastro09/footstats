import type {
  ApiErrorBody,
  Competition,
  DataSourceInfo,
  Match,
  MatchDetails,
  MatchStatus,
  Prediction,
  PredictionInput,
  RoundsSummary,
  Scorer,
  Standing,
  Team,
  User,
} from "../types";
import type { GroupDetail, GroupInput, GroupInvite, GroupSummary } from "../types";
import { expireSession, getSessionToken } from "../auth/session";
import { demoHeaders } from "./demoSettings";
import { send, TransportError, type TransportRequest, type TransportResponse } from "./transport";

const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string>;

  constructor(status: number, code: string, message: string, details?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const fallbackMessages: Record<number, string> = {
  400: "Os dados enviados são inválidos.",
  404: "O recurso solicitado não foi encontrado.",
  409: "Conflito com dados já existentes.",
  500: "O servidor encontrou um erro. Tente novamente em instantes.",
  503: "O servidor está indisponível no momento. Tente novamente em instantes.",
};

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    "message" in value
  );
}

interface RequestOptions {
  method?: TransportRequest["method"];
  body?: string;
}

// Função única usada por todas as chamadas: monta a requisição, coloca timeout de 15 s
// e transforma qualquer falha (rede, timeout, 4xx, 5xx) em ApiError com mensagem em português.
// Quem fala com a rede de fato é o transporte (./transport), que muda entre site e desktop.
async function request<T>(path: string, init: RequestOptions = {}, unwrap = true): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...demoHeaders(),
  };
  if (init.body) headers["Content-Type"] = "application/json";
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: TransportResponse;
  try {
    response = await send({
      method: init.method ?? "GET",
      path,
      headers,
      body: init.body,
      timeoutMs: TIMEOUT_MS,
    });
  } catch (error) {
    const timedOut = error instanceof TransportError && error.kind === "timeout";
    throw new ApiError(
      0,
      timedOut ? "TIMEOUT" : "NETWORK_ERROR",
      timedOut
        ? "O servidor demorou para responder. Se ele estava em repouso, pode levar até 1 minuto para iniciar. Tente novamente."
        : "Não foi possível conectar ao servidor. Verifique sua conexão."
    );
  }

  if (response.status === 204) return undefined as T;

  const { body } = response;

  if (response.status < 200 || response.status >= 300) {
    // A nossa API sempre responde erro como { error, message, details }.
    // Token vencido ou inválido: sai da conta para o site pedir login de novo.
    // Leituras (GET) tentam de novo como visitante, para a tela não mostrar erro por isso.
    if (response.status === 401 && token) {
      expireSession();
      if ((init.method ?? "GET") === "GET") return request<T>(path, init, unwrap);
    }
    if (isApiErrorBody(body)) {
      throw new ApiError(response.status, body.error, body.message, body.details);
    }
    throw new ApiError(
      response.status,
      "HTTP_ERROR",
      fallbackMessages[response.status] ?? `Erro inesperado (${response.status}).`
    );
  }

  return unwrap ? (body as { data: T }).data : (body as T);
}

function toQuery(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export interface MatchFilters {
  competition?: string;
  status?: MatchStatus;
  search?: string;
  /** Uma rodada inteira. Sem ela, a API devolve os destaques (rodada atual ± 1). */
  round?: number;
}

export interface ScorerFilters {
  competition: string;
  team?: string;
  limit?: number;
}

export const api = {
  health: () => request<{ status: string; dataSource: DataSourceInfo }>("/health", {}, false),
  matches: {
    list: (filters: MatchFilters = {}) =>
      request<Match[]>(
        `/api/matches${toQuery({ ...filters, round: filters.round ? String(filters.round) : undefined })}`
      ),
    get: (id: string) => request<Match>(`/api/matches/${encodeURIComponent(id)}`),
    details: (id: string) =>
      request<MatchDetails>(`/api/matches/${encodeURIComponent(id)}/details`),
  },
  rounds: {
    list: (competition: string) => request<RoundsSummary>(`/api/rounds${toQuery({ competition })}`),
  },
  competitions: {
    list: () => request<Competition[]>("/api/competitions"),
  },
  standings: {
    list: (competition: string) => request<Standing[]>(`/api/standings${toQuery({ competition })}`),
  },
  scorers: {
    list: (filters: ScorerFilters) =>
      request<Scorer[]>(
        `/api/scorers${toQuery({
          competition: filters.competition,
          team: filters.team,
          limit: filters.limit ? String(filters.limit) : undefined,
        })}`
      ),
  },
  teams: {
    get: (id: string) => request<Team>(`/api/teams/${encodeURIComponent(id)}`),
  },
  auth: {
    google: (credential: string) =>
      request<{ token: string; user: User }>("/api/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential }),
      }),
    me: () => request<User>("/api/auth/me"),
  },
  groups: {
    list: () => request<GroupSummary[]>("/api/groups"),
    get: (id: string) => request<GroupDetail>(`/api/groups/${encodeURIComponent(id)}`),
    create: (input: GroupInput) =>
      request<GroupDetail>("/api/groups", { method: "POST", body: JSON.stringify(input) }),
    invite: (code: string) => request<GroupInvite>(`/api/groups/invite/${encodeURIComponent(code)}`),
    join: (code: string) =>
      request<GroupDetail>(`/api/groups/invite/${encodeURIComponent(code)}/join`, { method: "POST" }),
    leave: (id: string) =>
      request<void>(`/api/groups/${encodeURIComponent(id)}/members/me`, { method: "DELETE" }, false),
    rename: (id: string, name: string) =>
      request<GroupDetail>(`/api/groups/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    remove: (id: string) =>
      request<void>(`/api/groups/${encodeURIComponent(id)}`, { method: "DELETE" }, false),
  },
  predictions: {
    list: () => request<Prediction[]>("/api/predictions"),
    create: (input: PredictionInput) =>
      request<Prediction>("/api/predictions", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    update: (id: string, input: PredictionInput) =>
      request<Prediction>(`/api/predictions/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(input),
      }),
    remove: (id: string) =>
      request<void>(`/api/predictions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
  },
};
