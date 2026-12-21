import Fastify, { type FastifyServerOptions } from "fastify";
import cors from "@fastify/cors";
import { loadEnv, type Env } from "./config/env.js";
import { registerErrorHandler } from "./plugins/error-handler.js";
import { registerSimulation } from "./plugins/simulation.js";
import { matchesRoutes } from "./modules/matches/matches.routes.js";
import { predictionsRoutes } from "./modules/predictions/predictions.routes.js";
import { standingsRoutes } from "./modules/standings/standings.routes.js";
import { teamsRoutes } from "./modules/teams/teams.routes.js";
import { scorersRoutes } from "./modules/scorers/scorers.routes.js";
import { competitionsRoutes } from "./modules/competitions/competitions.routes.js";
import {
  createPredictionsService,
  type PredictionsService,
} from "./modules/predictions/predictions.service.js";
import { createDataSource, type DataSource } from "./sources/index.js";
import { createStore, type Store } from "./store/index.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { groupsRoutes } from "./modules/groups/groups.routes.js";
import { createGroupsService, type GroupsService } from "./modules/groups/groups.service.js";
import { registerAuth } from "./plugins/auth.js";
import { createGoogleVerifier, type GoogleVerifier } from "./auth/google.js";
import { createSessionSigner } from "./auth/session.js";

declare module "fastify" {
  interface FastifyInstance {
    dataSource: DataSource;
    store: Store;
    predictions: PredictionsService;
    groups: GroupsService;
  }
}

export function createOriginMatcher(list: string) {
  const patterns = list
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean)
    .map((origin) => {
      if (!origin.includes("*")) return origin;
      const escaped = origin
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join("[a-z0-9-]*");
      return new RegExp(`^${escaped}$`, "i");
    });

  return (origin: string | undefined) =>
    !origin ||
    patterns.some((pattern) =>
      typeof pattern === "string" ? pattern === origin : pattern.test(origin)
    );
}

interface CreateAppOptions {
  env?: Env;
  logger?: FastifyServerOptions["logger"];
  dataSource?: DataSource;
  /** Para testes: outro banco (ex.: pg-mem) no lugar do DATABASE_URL. */
  store?: Store;
  /** Para testes: confere o token do Google sem chamar o Google. */
  verifyGoogle?: GoogleVerifier;
}

export async function createApp({
  env = loadEnv(),
  logger = true,
  dataSource,
  store,
  verifyGoogle,
}: CreateAppOptions = {}) {
  const app = Fastify({ logger });

  const source = dataSource ?? createDataSource(env, app.log);
  const storage = store ?? (await createStore(env.DATABASE_URL));
  app.decorate("dataSource", source);
  app.decorate("store", storage);
  app.decorate(
    "predictions",
    createPredictionsService(source, storage.predictions, { seed: storage.kind === "memory" })
  );
  app.decorate("groups", createGroupsService(source, storage.groups, storage.predictions));
  app.addHook("onClose", () => storage.close());

  if (storage.kind === "memory") {
    app.log.warn("DATABASE_URL não definido: contas e palpites ficam na memória e somem ao reiniciar.");
  }
  const googleVerifier =
    verifyGoogle ?? (env.GOOGLE_CLIENT_ID ? createGoogleVerifier(env.GOOGLE_CLIENT_ID) : null);

  const isAllowedOrigin = createOriginMatcher(env.CORS_ORIGIN);
  await app.register(cors, {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });

  registerErrorHandler(app);
  registerAuth(app, { verifyGoogle: googleVerifier, sessions: createSessionSigner(env.SESSION_SECRET) });
  registerSimulation(app);

  app.get("/health", async () => ({
    status: "ok",
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    dataSource: app.dataSource.info(),
    storage: app.store.kind,
    login: app.auth.verifyGoogle !== null,
  }));

  await app.register(
    async (api) => {
      await api.register(competitionsRoutes);
      await api.register(matchesRoutes);
      await api.register(standingsRoutes);
      await api.register(teamsRoutes);
      await api.register(scorersRoutes);
      await api.register(predictionsRoutes);
      await api.register(authRoutes);
      await api.register(groupsRoutes);
    },
    { prefix: "/api" }
  );

  return app;
}
