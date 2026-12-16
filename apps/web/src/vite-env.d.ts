/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** ID do cliente OAuth do Google. Sem ele, o botão "Entrar com Google" não aparece. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Definido no vite.config.ts (commit da Vercel ou horário do build). */
  readonly VITE_BUILD_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
