import type { FastifyInstance } from "fastify";
import { matchParamsSchema, matchesQuerySchema, roundsQuerySchema } from "./matches.schemas.js";
import { getMatch, getMatchDetails, listMatches, listRounds } from "./matches.service.js";
import { resolveCompetition } from "../../lib/competition.js";

export async function matchesRoutes(app: FastifyInstance) {
  app.get("/matches", async (request) => {
    const query = matchesQuerySchema.parse(request.query);
    const competition = resolveCompetition(app.dataSource, query.competition);
    return { data: await listMatches(app.dataSource, competition, query) };
  });

  app.get("/rounds", async (request) => {
    const query = roundsQuerySchema.parse(request.query);
    const competition = resolveCompetition(app.dataSource, query.competition);
    return { data: await listRounds(app.dataSource, competition) };
  });

  app.get("/matches/:id", async (request) => {
    const { id } = matchParamsSchema.parse(request.params);
    return { data: await getMatch(app.dataSource, id) };
  });

  app.get("/matches/:id/details", async (request) => {
    const { id } = matchParamsSchema.parse(request.params);
    return { data: await getMatchDetails(app.dataSource, id) };
  });
}
