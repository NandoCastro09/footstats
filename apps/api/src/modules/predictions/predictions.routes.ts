import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  accountPredictionSchema,
  predictionBodySchema,
  predictionParamsSchema,
  predictionsQuerySchema,
  predictionUpdateSchema,
} from "./predictions.schemas.js";

// Com conta, nome e e-mail vêm do Google; sem conta, continuam obrigatórios no formulário.
const parseCreate = (request: FastifyRequest) =>
  (request.user ? accountPredictionSchema : predictionBodySchema).parse(request.body);
const parseUpdate = (request: FastifyRequest) =>
  (request.user ? accountPredictionSchema : predictionUpdateSchema).parse(request.body);

export async function predictionsRoutes(app: FastifyInstance) {
  app.get("/predictions", async (request) => {
    const { matchId } = predictionsQuerySchema.parse(request.query);
    return { data: await app.predictions.list(matchId, request.user) };
  });

  app.post("/predictions", async (request, reply) => {
    const prediction = await app.predictions.create(parseCreate(request), request.user);
    return reply.status(201).send({ data: prediction });
  });

  app.put("/predictions/:id", async (request) => {
    const { id } = predictionParamsSchema.parse(request.params);
    // Primeiro quem pode: alguém sem permissão recebe 403, não um erro de campo.
    await app.predictions.assertCanChange(id, request.user);
    return { data: await app.predictions.update(id, parseUpdate(request), request.user) };
  });

  app.delete("/predictions/:id", async (request, reply) => {
    const { id } = predictionParamsSchema.parse(request.params);
    await app.predictions.remove(id, request.user);
    return reply.status(204).send();
  });
}
