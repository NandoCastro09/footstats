// Camada de transporte HTTP: o único lugar que fala com a rede.
// No site usa fetch. No app desktop (apps/desktop) este arquivo é trocado, na hora do build,
// por uma versão que envia a requisição ao processo principal do Electron via IPC.

export interface TransportRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Caminho relativo à API, ex.: "/api/matches?status=live". */
  path: string;
  headers: Record<string, string>;
  /** Corpo já serializado em JSON. */
  body?: string;
  timeoutMs: number;
}

export interface TransportResponse {
  status: number;
  /** JSON da resposta, ou null quando não há corpo. */
  body: unknown;
}

/** Falha antes de existir uma resposta HTTP. */
export class TransportError extends Error {
  readonly kind: "network" | "timeout";

  constructor(kind: "network" | "timeout") {
    super(kind === "timeout" ? "Tempo esgotado" : "Falha de rede");
    this.name = "TransportError";
    this.kind = kind;
  }
}

const BASE_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export async function send(request: TransportRequest): Promise<TransportResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), request.timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${request.path}`, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "AbortError";
    throw new TransportError(timedOut ? "timeout" : "network");
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 204) return { status: 204, body: null };
  return { status: response.status, body: await response.json().catch(() => null) };
}
