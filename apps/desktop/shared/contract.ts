// Contrato entre a interface (renderer) e o processo principal do Electron.
// Só tipos: o preload roda em sandbox e não pode importar código de outros arquivos.

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Mesmo formato do transporte do site (apps/web/src/services/transport.ts). */
export interface TransportRequest {
  method: HttpMethod;
  /** Caminho da API, ex.: "/api/predictions". Sempre relativo ao servidor configurado. */
  path: string;
  headers: Record<string, string>;
  /** Corpo já serializado em JSON. */
  body?: string;
  timeoutMs: number;
}

/**
 * Resultado serializável: exceções perdem seus dados ao atravessar o IPC.
 * network: sem conexão / servidor fora do ar · timeout: demorou demais
 * invalid-request: a interface pediu algo que o processo principal não permite
 */
export type TransportResult =
  | { ok: true; status: number; body: unknown }
  | {
      ok: false;
      kind: "network" | "timeout" | "invalid-request";
      message: string;
    };

export interface DesktopSettings {
  apiUrl: string;
  /** Modo demonstração: manda as requisições para um endereço fora do ar. */
  simulateOffline: boolean;
}

export interface AppInfo {
  version: string;
  defaultApiUrl: string;
  localApiUrl: string;
  electron: string;
  chrome: string;
  node: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  detail?: string;
  confirmLabel: string;
}

/** Rotas que o menu nativo pode abrir (atalhos Ctrl+1..4 e Ctrl+,). */
export type AppRoute =
  "/" | "/classificacao" | "/palpites" | "/ligas" | "/configuracoes";

/** O que o preload expõe em window.footstats. */
export interface DesktopBridge {
  request(request: TransportRequest): Promise<TransportResult>;
  getSettings(): Promise<DesktopSettings>;
  updateSettings(patch: Partial<DesktopSettings>): Promise<DesktopSettings>;
  getAppInfo(): Promise<AppInfo>;
  /** Caixa de diálogo nativa; true se o usuário confirmou. */
  confirm(options: ConfirmOptions): Promise<boolean>;
  /** Abre o menu do app (Arquivo, Ir para, Exibir, Ajuda) na posição indicada. */
  popupMenu(x: number, y: number): void;
  onNavigate(listener: (route: AppRoute) => void): () => void;
}
