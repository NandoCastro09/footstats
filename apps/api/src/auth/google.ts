import { createRemoteJWKSet, jwtVerify } from "jose";
import type { GoogleProfile } from "../store/types.js";

/** Confere o token que o botão "Entrar com Google" entrega ao site e devolve quem é a pessoa. */
export type GoogleVerifier = (credential: string) => Promise<GoogleProfile>;

export class InvalidGoogleToken extends Error {
  constructor(reason: string) {
    super(`Token do Google inválido: ${reason}`);
    this.name = "InvalidGoogleToken";
  }
}

// Chaves públicas que o Google usa para assinar os tokens. O jose guarda em cache e
// busca de novo quando o Google troca as chaves.
const GOOGLE_KEYS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export function createGoogleVerifier(clientId: string): GoogleVerifier {
  return async (credential) => {
    let payload;
    try {
      ({ payload } = await jwtVerify(credential, GOOGLE_KEYS, {
        issuer: ["accounts.google.com", "https://accounts.google.com"],
        audience: clientId,
      }));
    } catch (error) {
      throw new InvalidGoogleToken(error instanceof Error ? error.message : "assinatura");
    }

    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!payload.sub || !email) throw new InvalidGoogleToken("sem e-mail");
    if (payload.email_verified !== true) throw new InvalidGoogleToken("e-mail não verificado");

    const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : email.split("@")[0];
    return {
      googleSub: payload.sub,
      email,
      name: name.slice(0, 60),
      pictureUrl: typeof payload.picture === "string" ? payload.picture : null,
    };
  };
}
