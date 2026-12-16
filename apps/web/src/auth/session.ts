// Guarda o token da sessão (o da API, não o do Google) entre visitas.
// O navegador pode recusar o localStorage (modo privado, cookies bloqueados): aí a sessão dura só até fechar a aba.

const KEY = "footstats.session";
const EXPIRED_EVENT = "footstats:session-expired";
let memoryToken: string | null = null;

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setSessionToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    // Sem localStorage: fica só na memória.
  }
}

/** Chamado pela camada de API quando o servidor responde 401 a uma requisição com token. */
export function expireSession() {
  setSessionToken(null);
  window.dispatchEvent(new Event(EXPIRED_EVENT));
}

export function onSessionExpired(listener: () => void) {
  window.addEventListener(EXPIRED_EVENT, listener);
  return () => window.removeEventListener(EXPIRED_EVENT, listener);
}
