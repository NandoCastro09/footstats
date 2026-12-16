import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { InvalidGoogleToken } from "../../auth/google.js";
import { serviceUnavailable, unauthorized } from "../../lib/errors.js";
import { toPublicUser } from "../../plugins/auth.js";

const googleBodySchema = z.object(
  {
    credential: z
      .string({ required_error: "Token do Google ausente." })
      .min(1, "Token do Google ausente."),
  },
  { required_error: "O corpo da requisição é obrigatório." }
);

export async function authRoutes(app: FastifyInstance) {
  // O site manda o token que o botão do Google devolveu; a API confere com o Google,
  // cria ou atualiza a conta e devolve a sessão da própria API.
  app.post("/auth/google", async (request) => {
    const verify = app.auth.verifyGoogle;
    if (!verify) throw serviceUnavailable("O login com Google não está configurado neste servidor.");

    const { credential } = googleBodySchema.parse(request.body);
    let profile;
    try {
      profile = await verify(credential);
    } catch (error) {
      if (error instanceof InvalidGoogleToken) {
        request.log.warn({ reason: error.message }, "login Google recusado");
        throw unauthorized("Não foi possível confirmar sua conta Google. Tente entrar de novo.");
      }
      throw error;
    }

    const user = await app.store.users.upsertGoogle(profile);
    const token = await app.auth.sessions.sign(user.id);
    return { data: { token, user: toPublicUser(user) } };
  });

  app.get("/auth/me", async (request) => {
    if (!request.user) throw unauthorized();
    return { data: toPublicUser(request.user) };
  });
}
