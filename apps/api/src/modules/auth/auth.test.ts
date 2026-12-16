import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { newDb } from "pg-mem";
import type { Pool } from "pg";
import { createApp } from "../../app.js";
import { InvalidGoogleToken, type GoogleVerifier } from "../../auth/google.js";
import { createPostgresStore, migrate } from "../../store/index.js";
import type { Store } from "../../store/types.js";
import type { Env } from "../../config/env.js";
import type { Match, Prediction } from "../../types.js";

const env: Env = {
  NODE_ENV: "test",
  PORT: 0,
  HOST: "127.0.0.1",
  CORS_ORIGIN: "http://localhost:5173",
  DATA_SOURCE: "mock",
  FOOTBALL_DATA_TOKEN: undefined,
  API_FOOTBALL_KEY: undefined,
  DATABASE_URL: undefined,
  GOOGLE_CLIENT_ID: undefined,
  SESSION_SECRET: "segredo-de-teste-com-mais-de-32-caracteres",
};

// Finge ser o Google: o "token" é o próprio e-mail da pessoa.
const fakeGoogle: GoogleVerifier = async (credential) => {
  if (!credential.endsWith("@gmail.com")) throw new InvalidGoogleToken("token falso");
  const name = credential.split("@")[0];
  return { googleSub: `sub-${name}`, email: credential, name, pictureUrl: null };
};

async function postgresStore(): Promise<Store> {
  const { Pool: MemPool } = newDb({ noAstCoverageCheck: true }).adapters.createPg();
  const pool = new MemPool() as unknown as Pool;
  await migrate(pool);
  return createPostgresStore(pool);
}

let apps: FastifyInstance[] = [];
async function makeApp(options: { store?: Store; verifyGoogle?: GoogleVerifier | null } = {}) {
  const app = await createApp({
    env,
    logger: false,
    store: options.store,
    verifyGoogle: options.verifyGoogle === null ? undefined : (options.verifyGoogle ?? fakeGoogle),
  });
  apps.push(app);
  return app;
}
afterEach(async () => {
  await Promise.all(apps.map((app) => app.close()));
  apps = [];
});

async function login(app: FastifyInstance, email: string) {
  const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: { credential: email } });
  expect(res.statusCode).toBe(200);
  return res.json().data as { token: string; user: { id: string; name: string; email: string } };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function scheduledMatchIds(app: FastifyInstance) {
  const taken = new Set(
    ((await app.inject({ url: "/api/predictions" })).json().data as Prediction[]).map((p) => p.matchId)
  );
  const matches: Match[] = (await app.inject({ url: "/api/matches?status=scheduled" })).json().data;
  return matches.map((m) => m.id).filter((id) => !taken.has(id));
}

const score = (matchId: string) => ({ matchId, homeGoals: 1, awayGoals: 0, comment: "" });

describe("login com Google", () => {
  it("sem GOOGLE_CLIENT_ID o login responde 503 e o /health avisa", async () => {
    const app = await makeApp({ verifyGoogle: null });
    const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: { credential: "x" } });
    expect(res.statusCode).toBe(503);
    expect((await app.inject({ url: "/health" })).json()).toMatchObject({ login: false, storage: "memory" });
  });

  it("cria a conta e devolve a sessão; /auth/me devolve quem está logado", async () => {
    const app = await makeApp();
    const { token, user } = await login(app, "nando@gmail.com");
    expect(user).toMatchObject({ email: "nando@gmail.com", name: "nando" });
    expect(user).not.toHaveProperty("googleSub");

    const me = await app.inject({ url: "/api/auth/me", headers: auth(token) });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.id).toBe(user.id);
  });

  it("entrar de novo mantém a mesma conta", async () => {
    const app = await makeApp();
    const first = await login(app, "nando@gmail.com");
    const second = await login(app, "nando@gmail.com");
    expect(second.user.id).toBe(first.user.id);
  });

  it("token do Google recusado: 401", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: { credential: "falso@x.com" } });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "UNAUTHORIZED" });
  });

  it("corpo sem credential: 400", async () => {
    const app = await makeApp();
    const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it("/auth/me sem token: 401; token adulterado: 401 em qualquer rota", async () => {
    const app = await makeApp();
    expect((await app.inject({ url: "/api/auth/me" })).statusCode).toBe(401);
    const { token } = await login(app, "nando@gmail.com");
    const res = await app.inject({ url: "/api/matches", headers: auth(`${token}x`) });
    expect(res.statusCode).toBe(401);
    expect(res.json().message).toMatch(/sessão expirou/i);
  });

  it("sessão de outro servidor (outro segredo) não vale", async () => {
    const app = await makeApp();
    const { token } = await login(app, "nando@gmail.com");
    const other = await createApp({ env: { ...env, SESSION_SECRET: "outro-segredo-com-mais-de-32-caracteres!!" }, logger: false, verifyGoogle: fakeGoogle });
    apps.push(other);
    expect((await other.inject({ url: "/api/auth/me", headers: auth(token) })).statusCode).toBe(401);
  });
});

describe("palpites com conta", () => {
  it("usa nome e e-mail da conta, mesmo sem mandar no corpo", async () => {
    const app = await makeApp();
    const { token } = await login(app, "nando@gmail.com");
    const [matchId] = await scheduledMatchIds(app);
    const res = await app.inject({ method: "POST", url: "/api/predictions", headers: auth(token), payload: score(matchId) });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toMatchObject({ name: "nando", fromAccount: true, mine: true });
    expect(res.json().data).not.toHaveProperty("userId");
  });

  it("sem conta, nome e e-mail continuam obrigatórios", async () => {
    const app = await makeApp();
    const [matchId] = await scheduledMatchIds(app);
    const res = await app.inject({ method: "POST", url: "/api/predictions", payload: score(matchId) });
    expect(res.statusCode).toBe(400);
    expect(res.json().details).toMatchObject({ name: expect.any(String), email: expect.any(String) });
  });

  it("um palpite por conta em cada partida", async () => {
    const app = await makeApp();
    const { token } = await login(app, "nando@gmail.com");
    const [matchId] = await scheduledMatchIds(app);
    await app.inject({ method: "POST", url: "/api/predictions", headers: auth(token), payload: score(matchId) });
    const again = await app.inject({ method: "POST", url: "/api/predictions", headers: auth(token), payload: score(matchId) });
    expect(again.statusCode).toBe(409);
  });

  it("só o dono edita ou exclui; a lista marca o que é meu", async () => {
    const app = await makeApp();
    const nando = await login(app, "nando@gmail.com");
    const ana = await login(app, "ana@gmail.com");
    const [matchId] = await scheduledMatchIds(app);
    const created = (
      await app.inject({ method: "POST", url: "/api/predictions", headers: auth(nando.token), payload: score(matchId) })
    ).json().data as Prediction;

    const put = (headers = {}) =>
      app.inject({ method: "PUT", url: `/api/predictions/${created.id}`, headers, payload: { ...score(matchId), homeGoals: 3 } });
    expect((await put(auth(ana.token))).statusCode).toBe(403);
    expect((await put()).statusCode).toBe(403);
    const ok = await put(auth(nando.token));
    expect(ok.statusCode).toBe(200);
    expect(ok.json().data.homeGoals).toBe(3);

    const mineFor = async (token?: string) =>
      ((await app.inject({ url: `/api/predictions?matchId=${matchId}`, headers: token ? auth(token) : {} })).json()
        .data as Prediction[])[0].mine;
    expect(await mineFor(nando.token)).toBe(true);
    expect(await mineFor(ana.token)).toBe(false);
    expect(await mineFor()).toBe(false);

    const del = (headers = {}) => app.inject({ method: "DELETE", url: `/api/predictions/${created.id}`, headers });
    expect((await del(auth(ana.token))).statusCode).toBe(403);
    expect((await del(auth(nando.token))).statusCode).toBe(204);
  });

  it("palpites antigos, sem conta, continuam editáveis como antes", async () => {
    const app = await makeApp();
    const [seed] = (await app.inject({ url: "/api/predictions" })).json().data as Prediction[];
    expect(seed.fromAccount).toBe(false);
    const res = await app.inject({
      method: "PUT",
      url: `/api/predictions/${seed.id}`,
      payload: { name: seed.name, matchId: seed.matchId, homeGoals: 0, awayGoals: 0, comment: "" },
    });
    expect(res.statusCode).toBe(200);
  });
});

describe("com Postgres", () => {
  it("palpites e contas sobrevivem quando a API reinicia, e não há palpites de exemplo", async () => {
    const store = await postgresStore();
    const first = await makeApp({ store });
    expect((await first.inject({ url: "/api/predictions" })).json().data).toEqual([]);
    expect((await first.inject({ url: "/health" })).json().storage).toBe("postgres");

    const { token, user } = await login(first, "nando@gmail.com");
    const [matchId] = await scheduledMatchIds(first);
    await first.inject({ method: "POST", url: "/api/predictions", headers: auth(token), payload: score(matchId) });

    // "Reinicia": outro app usando o mesmo banco (o close do primeiro fecharia o pool).
    const second = await createApp({ env, logger: false, store, verifyGoogle: fakeGoogle });
    const list = (await second.inject({ url: "/api/predictions", headers: auth(token) })).json().data as Prediction[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ matchId, name: user.name, mine: true });
    await store.close();
  });
});
