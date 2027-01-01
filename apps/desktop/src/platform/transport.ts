// Versão desktop de apps/web/src/services/transport.ts.
// O vite.config.mts troca o arquivo do site por este: o restante do código do site
// (api.ts, telas, validação) continua igual, só o "cano" por onde a requisição passa muda.
//
// Em vez de fetch, a requisição vai para o processo principal do Electron via IPC
// (electron/preload.ts → electron/http.ts), que é quem acessa a rede.

export interface TransportRequest {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
}

export interface TransportResponse {
  status: number;
  body: unknown;
}

export class TransportError extends Error {
  readonly kind: "network" | "timeout";

  constructor(kind: "network" | "timeout") {
    super(kind === "timeout" ? "Tempo esgotado" : "Falha de rede");
    this.name = "TransportError";
    this.kind = kind;
  }
}

export async function send(
  request: TransportRequest
): Promise<TransportResponse> {
  if (!window.footstats) throw new TransportError("network");
  const result = await window.footstats.request(request);
  if (!result.ok)
    throw new TransportError(result.kind === "timeout" ? "timeout" : "network");
  return { status: result.status, body: result.body };
}
