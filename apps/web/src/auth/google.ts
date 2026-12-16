// Carrega o script "Entrar com Google" (Google Identity Services) uma vez só, sob demanda.
// Documentação: https://developers.google.com/identity/gsi/web

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

interface CredentialResponse {
  credential: string;
}

interface ButtonOptions {
  type?: "standard" | "icon";
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signin" | "continue_with";
  shape?: "rectangular" | "pill" | "circle" | "square";
  locale?: string;
  width?: number;
}

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: CredentialResponse) => void;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
      }): void;
      renderButton(element: HTMLElement, options: ButtonOptions): void;
      disableAutoSelect(): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

let loading: Promise<GoogleIdentity> | null = null;
let callback: (credential: string) => void = () => {};

/** Quem recebe o token quando a pessoa termina o login no popup do Google. */
export function setGoogleCallback(listener: (credential: string) => void) {
  callback = listener;
}

export function loadGoogle(): Promise<GoogleIdentity> {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const ready = () => {
      const google = window.google!;
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: ({ credential }) => callback(credential),
        cancel_on_tap_outside: true,
      });
      resolve(google);
    };
    if (window.google?.accounts) return ready();

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = ready;
    script.onerror = () => {
      loading = null;
      reject(new Error("Não foi possível carregar o login do Google."));
    };
    document.head.appendChild(script);
  });
  return loading;
}
