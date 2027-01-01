import type { FastifyInstance, FastifyRequest } from "fastify";
import { unauthorized } from "../../lib/errors.js";
import { groupBodySchema, groupParamsSchema, groupRenameSchema, inviteParamsSchema } from "./groups.schemas.js";

// Bolões exigem conta: o ranking é por pessoa.
function requireUser(request: FastifyRequest) {
  if (!request.user) throw unauthorized("Entre com o Google para participar de bolões.");
  return request.user;
}

export async function groupsRoutes(app: FastifyInstance) {
  app.get("/groups", async (request) => ({
    data: await app.groups.listMine(requireUser(request)),
  }));

  app.post("/groups", async (request, reply) => {
    const user = requireUser(request);
    const group = await app.groups.create(groupBodySchema.parse(request.body), user);
    return reply.status(201).send({ data: group });
  });

  app.get("/groups/:id", async (request) => {
    const user = requireUser(request);
    const { id } = groupParamsSchema.parse(request.params);
    return { data: await app.groups.get(id, user) };
  });

  // Renomear: só o dono. Responde o bolão já com o nome novo.
  app.patch("/groups/:id", async (request) => {
    const user = requireUser(request);
    const { id } = groupParamsSchema.parse(request.params);
    return { data: await app.groups.rename(id, groupRenameSchema.parse(request.body), user) };
  });

  // Prévia do convite: funciona sem login, para o link mostrar o nome do bolão.
  app.get("/groups/invite/:code", async (request) => {
    const { code } = inviteParamsSchema.parse(request.params);
    return { data: await app.groups.invite(code, request.user) };
  });

  app.post("/groups/invite/:code/join", async (request) => {
    const user = requireUser(request);
    const { code } = inviteParamsSchema.parse(request.params);
    return { data: await app.groups.join(code, user) };
  });

  app.delete("/groups/:id/members/me", async (request, reply) => {
    const user = requireUser(request);
    const { id } = groupParamsSchema.parse(request.params);
    await app.groups.leave(id, user);
    return reply.status(204).send();
  });

  app.delete("/groups/:id", async (request, reply) => {
    const user = requireUser(request);
    const { id } = groupParamsSchema.parse(request.params);
    await app.groups.remove(id, user);
    return reply.status(204).send();
  });
}
