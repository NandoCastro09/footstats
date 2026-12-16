import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

// A sessão é um token assinado pela própria API (não o do Google), válido por 30 dias.
// O site guarda o token e manda no cabeçalho Authorization: Bearer <token>.
const ISSUER = "footstats-api";
const DURATION = "30d";

export interface SessionSigner {
  sign(userId: string): Promise<string>;
  /** Devolve o id do usuário, ou null se o token for inválido ou estiver vencido. */
  verify(token: string): Promise<string | null>;
}

export function createSessionSigner(secret: string | undefined): SessionSigner {
  // Sem segredo configurado (desenvolvimento), usa um aleatório: as sessões caem ao reiniciar.
  const key = new TextEncoder().encode(secret ?? randomBytes(32).toString("hex"));

  return {
    async sign(userId) {
      return new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(userId)
        .setIssuer(ISSUER)
        .setIssuedAt()
        .setExpirationTime(DURATION)
        .sign(key);
    },
    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, key, { issuer: ISSUER, algorithms: ["HS256"] });
        return payload.sub ?? null;
      } catch {
        return null;
      }
    },
  };
}
