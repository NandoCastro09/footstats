import type {
  HttpMethod,
  TransportRequest,
  TransportResult,
} from "../shared/contract";
import { getSettings } from "./settings";

// Porta fechada: a conexão é recusada de verdade, igual a um servidor fora do ar.
const UNREACHABLE_URL = "http://127.0.0.1:9";
const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
// Só estes cabeçalhos passam: a interface não consegue mandar cookies, Authorization etc.
const ALLOWED_HEADERS = new Set([
  "accept",
  "content-type",
  "x-simulate-error",
  "x-simulate-delay",
]);

const NETWORK_MESSAGE = "Não foi possível conectar ao servidor.";
const TIMEOUT_MESSAGE = "O servidor demorou para responder.";

/** A interface só pode chamar rotas da própria API, nunca uma URL qualquer. */
function parseRequest(input: unknown): TransportRequest | null {
  if (!input || typeof input !== "object") return null;
  const { method, path, headers, body, timeoutMs } = input as Record<
    string,
    unknown
  >;
  if (!METHODS.includes(method as HttpMethod)) return null;
  if (typeof path !== "string" || path.includes("..")) return null;
  if (!/^\/(api\/[\w\-/?=&%.,]*|health)$/.test(path)) return null;
  if (body !== undefined && typeof body !== "string") return null;

  const safeHeaders: Record<string, string> = {};
  if (headers && typeof headers === "object") {
    for (const [name, value] of Object.entries(headers)) {
      if (ALLOWED_HEADERS.has(name.toLowerCase()) && typeof value === "string")
        safeHeaders[name] = value;
    }
  }
  const timeout =
    typeof timeoutMs === "number"
      ? Math.min(Math.max(timeoutMs, 1_000), 60_000)
      : 15_000;
  return {
    method: method as HttpMethod,
    path,
    headers: safeHeaders,
    body,
    timeoutMs: timeout,
  };
}

/** Faz a requisição HTTP no processo principal (Node.js) e devolve um resultado serializável. */
export async function apiRequest(input: unknown): Promise<TransportResult> {
  const request = parseRequest(input);
  if (!request)
    return {
      ok: false,
      kind: "invalid-request",
      message: "Requisição não permitida.",
    };

  const { apiUrl, simulateOffline } = getSettings();
  // Simulação: tenta um endereço fora do ar com prazo curto (o Windows demora ~2 s para recusar).
  const url = new URL(request.path, simulateOffline ? UNREACHABLE_URL : apiUrl);
  if (simulateOffline) request.timeoutMs = 600;

  let response: Response;
  try {
    response = await fetch(url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: AbortSignal.timeout(request.timeoutMs),
    });
  } catch (error) {
    const name = (error as Error).name;
    return !simulateOffline &&
      (name === "TimeoutError" || name === "AbortError")
      ? { ok: false, kind: "timeout", message: TIMEOUT_MESSAGE }
      : { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  if (response.status === 204) return { ok: true, status: 204, body: null };
  return {
    ok: true,
    status: response.status,
    body: await response.json().catch(() => null),
  };
}
