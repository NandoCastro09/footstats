import type { FastifyInstance, FastifyRequest } from "fastify";
import { unauthorized } from "../../lib/errors.js";
import {
  predictionBodySchema,
  predictionParamsSchema,
  predictionsQuerySchema,
} from "./predictions.schemas.js";

// Palpites exigem conta: o ranking dos bolões é por pessoa.
function requireUser(request: FastifyRequest) {
  if (!request.user) throw unauthorized("Entre com o Google para fazer e ver seus palpites.");
  return request.user;
}

export async function predictionsRoutes(app: FastifyInstance) {
  app.get("/predictions", async (request) => {
    const user = requireUser(request);
    const { matchId } = predictionsQuerySchema.parse(request.query);
    return { data: await app.predictions.list(user, matchId) };
  });

  app.post("/predictions", async (request, reply) => {
    const user = requireUser(request);
    const prediction = await app.predictions.create(predictionBodySchema.parse(request.body), user);
    return reply.status(201).send({ data: prediction });
  });

  app.put("/predictions/:id", async (request) => {
    const user = requireUser(request);
    const { id } = predictionParamsSchema.parse(request.params);
    // Primeiro quem pode: alguém sem permissão recebe 403, não um erro de campo.
    await app.predictions.assertCanChange(id, user);
    return { data: await app.predictions.update(id, predictionBodySchema.parse(request.body), user) };
  });

  app.delete("/predictions/:id", async (request, reply) => {
    const user = requireUser(request);
    const { id } = predictionParamsSchema.parse(request.params);
    await app.predictions.remove(id, user);
    return reply.status(204).send();
  });
}
