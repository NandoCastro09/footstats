import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { DesktopSettings } from "../shared/contract";

export const DEFAULT_API_URL = "https://footstats-api.onrender.com";
export const LOCAL_API_URL = "http://localhost:3000";

// Configurações salvas em %APPDATA%/FootStats Desktop/settings.json.
const file = () => path.join(app.getPath("userData"), "settings.json");

export function normalizeApiUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

let current: DesktopSettings | null = null;

export function getSettings(): DesktopSettings {
  if (current) return current;
  // FOOTSTATS_API_URL permite apontar para outra API sem abrir a tela (ex.: em testes).
  current = {
    apiUrl: normalizeApiUrl(process.env.FOOTSTATS_API_URL) ?? DEFAULT_API_URL,
    simulateOffline: false,
  };
  try {
    const saved = JSON.parse(
      fs.readFileSync(file(), "utf8")
    ) as Partial<DesktopSettings>;
    if (!process.env.FOOTSTATS_API_URL)
      current.apiUrl = normalizeApiUrl(saved.apiUrl) ?? current.apiUrl;
  } catch {
    // Primeiro uso ou arquivo corrompido: fica com o padrão.
  }
  // A simulação de falha nunca é salva: o app sempre abre funcionando normalmente.
  return current;
}

/** Valida o que veio da interface antes de aceitar (o renderer não é confiável). */
export function updateSettings(patch: unknown): DesktopSettings {
  const next = { ...getSettings() };
  if (patch && typeof patch === "object") {
    const { apiUrl, simulateOffline } = patch as Record<string, unknown>;
    if (apiUrl !== undefined) {
      const normalized = normalizeApiUrl(apiUrl);
      if (!normalized) throw new Error("Endereço da API inválido.");
      next.apiUrl = normalized;
    }
    if (simulateOffline !== undefined)
      next.simulateOffline = simulateOffline === true;
  }
  current = next;
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify({ apiUrl: next.apiUrl }, null, 2));
  return next;
}
