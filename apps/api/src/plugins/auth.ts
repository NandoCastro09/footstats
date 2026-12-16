import type { FastifyInstance, FastifyRequest } from "fastify";
import type { SessionSigner } from "../auth/session.js";
import type { GoogleVerifier } from "../auth/google.js";
import type { PublicUser, UserRecord } from "../types.js";
import { unauthorized } from "../lib/errors.js";

declare module "fastify" {
  interface FastifyInstance {
    auth: {
      /** null quando GOOGLE_CLIENT_ID não está configurado: login desligado. */
      verifyGoogle: GoogleVerifier | null;
      sessions: SessionSigner;
    };
  }
  interface FastifyRequest {
    /** Conta de quem fez a requisição, ou null se não mandou token. */
    user: UserRecord | null;
  }
}

export const toPublicUser = ({ id, email, name, pictureUrl }: UserRecord): PublicUser => ({
  id,
  email,
  name,
  pictureUrl,
});

function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

// Lê o "Authorization: Bearer <token>" de cada requisição e preenche request.user.
// Sem token: segue como visitante. Token inválido, vencido ou de conta apagada: 401,
// para o site saber que precisa pedir login de novo (em vez de agir como visitante sem avisar).
export function registerAuth(
  app: FastifyInstance,
  options: { verifyGoogle: GoogleVerifier | null; sessions: SessionSigner }
) {
  app.decorate("auth", options);
  app.decorateRequest("user", null);

  app.addHook("onRequest", async (request) => {
    request.user = null;
    const token = bearerToken(request);
    if (!token) return;

    const userId = await options.sessions.verify(token);
    const user = userId ? await app.store.users.findById(userId) : null;
    if (!user) throw unauthorized("Sua sessão expirou. Entre de novo com o Google.");
    request.user = user;
  });
}
