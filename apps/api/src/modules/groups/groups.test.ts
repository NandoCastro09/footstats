import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { newDb } from "pg-mem";
import type { Pool } from "pg";
import { createApp } from "../../app.js";
import { InvalidGoogleToken, type GoogleVerifier } from "../../auth/google.js";
import { createPostgresStore, migrate } from "../../store/index.js";
import type { Store } from "../../store/types.js";
import type { Env } from "../../config/env.js";
import type { GroupDetail, Match, Prediction } from "../../types.js";
import { MAX_MEMBERS, newInviteCode } from "./groups.service.js";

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

// "Google" falso: o token é o próprio e-mail.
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
afterEach(async () => {
  await Promise.all(apps.map((app) => app.close()));
  apps = [];
});

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

describe.each([
  ["memória", async () => undefined],
  ["postgres", postgresStore],
])("bolões (%s)", (_name, makeStore) => {
  async function setup() {
    const app = await createApp({ env, logger: false, store: await makeStore(), verifyGoogle: fakeGoogle });
    apps.push(app);
    const login = async (email: string) => {
      const res = await app.inject({ method: "POST", url: "/api/auth/google", payload: { credential: email } });
      return res.json().data as { token: string; user: { id: string; name: string; email: string } };
    };
    const createGroup = async (token: string, payload: object = { name: "Bolão da firma" }) =>
      app.inject({ method: "POST", url: "/api/groups", headers: auth(token), payload });
    return { app, login, createGroup };
  }

  // Palpite direto no banco: pela API só dá para palpitar em jogo que não começou,
  // e o ranking precisa de jogos já encerrados.
  async function guess(app: FastifyInstance, user: { id: string; name: string; email: string }, match: Match, homeGoals: number, awayGoals: number) {
    const now = new Date().toISOString();
    await app.store.predictions.insert({
      id: randomUUID(),
      userId: user.id,
      name: user.name,
      email: user.email,
      matchId: match.id,
      homeGoals,
      awayGoals,
      comment: "",
      createdAt: now,
      updatedAt: now,
    });
  }

  async function finishedMatches(app: FastifyInstance): Promise<Match[]> {
    const matches: Match[] = (await app.inject({ url: "/api/matches?status=finished" })).json().data;
    return matches.filter((m) => m.homeScore !== null && m.awayScore !== null);
  }

  it("exige login", async () => {
    const { app } = await setup();
    expect((await app.inject({ url: "/api/groups" })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/api/groups", payload: { name: "Teste" } })).statusCode).toBe(401);
  });

  it("cria o bolão com o dono como único membro e um código de convite", async () => {
    const { login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const res = await createGroup(nando.token);
    expect(res.statusCode).toBe(201);
    const group = res.json().data as GroupDetail;
    expect(group).toMatchObject({ name: "Bolão da firma", competition: "BSA", memberCount: 1, isOwner: true });
    expect(group.inviteCode).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    expect(group.ranking).toEqual([expect.objectContaining({ position: 1, name: "nando", points: 0, isMe: true })]);
  });

  it("valida nome e campeonato", async () => {
    const { login, createGroup } = await setup();
    const { token } = await login("nando@gmail.com");
    const curto = await createGroup(token, { name: "ab" });
    expect(curto.statusCode).toBe(400);
    expect(curto.json().details.name).toMatch(/3 caracteres/);
    const liga = await createGroup(token, { name: "Bolão", competition: "XYZ" });
    expect(liga.statusCode).toBe(400);
    expect(liga.json().details.competition).toBeDefined();
  });

  it("convite: prévia sem login, entrar uma vez só, aparece na lista de quem entrou", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const ana = await login("ana@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;

    const preview = await app.inject({ url: `/api/groups/invite/${group.inviteCode.toLowerCase()}` });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().data).toEqual({ name: "Bolão da firma", competition: "BSA", memberCount: 1, alreadyMember: false });
    expect((await app.inject({ url: "/api/groups/invite/NAOEXISTE" })).statusCode).toBe(404);

    const join = () => app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(ana.token) });
    expect((await join()).json().data.memberCount).toBe(2);
    expect((await join()).json().data.memberCount).toBe(2);

    const mine = (await app.inject({ url: "/api/groups", headers: auth(ana.token) })).json().data;
    expect(mine).toEqual([expect.objectContaining({ id: group.id, isOwner: false, memberCount: 2 })]);
    const again = await app.inject({ url: `/api/groups/invite/${group.inviteCode}`, headers: auth(ana.token) });
    expect(again.json().data.alreadyMember).toBe(true);
  });

  it("quem não é membro não vê o bolão (404)", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const intruso = await login("intruso@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    expect((await app.inject({ url: `/api/groups/${group.id}`, headers: auth(intruso.token) })).statusCode).toBe(404);
  });

  it("ranking: 3 pontos placar exato, 1 resultado, só o campeonato do bolão, empate na mesma posição", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const ana = await login("ana@gmail.com");
    const bia = await login("bia@gmail.com");
    const caio = await login("caio@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    for (const u of [ana, bia, caio]) {
      await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(u.token) });
    }

    const [m1, m2] = (await finishedMatches(app)).filter((m) => m.competition === "BSA");
    expect(m1 && m2).toBeTruthy();
    const outcomeOnly = (m: Match): [number, number] =>
      m.homeScore! > m.awayScore! ? [m.homeScore! + 1, m.awayScore!] : m.homeScore! < m.awayScore! ? [m.homeScore!, m.awayScore! + 1] : [m.homeScore! + 1, m.awayScore! + 1];
    const wrong = (m: Match): [number, number] =>
      m.homeScore! > m.awayScore! ? [0, 1] : m.homeScore! < m.awayScore! ? [1, 0] : [1, 0];

    await guess(app, nando.user, m1, m1.homeScore!, m1.awayScore!); // 3
    await guess(app, nando.user, m2, ...outcomeOnly(m2)); // 1 -> 4
    await guess(app, ana.user, m1, ...outcomeOnly(m1)); // 1
    await guess(app, ana.user, m2, ...wrong(m2)); // 0 -> 1
    await guess(app, bia.user, m1, ...outcomeOnly(m1)); // 1, empata com a Ana
    // caio: sem palpites

    const ranking = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(ana.token) })).json().data.ranking;
    expect(ranking.map((r: { name: string; position: number; points: number }) => [r.name, r.position, r.points])).toEqual([
      ["nando", 1, 4],
      ["ana", 2, 1],
      ["bia", 2, 1],
      ["caio", 4, 0],
    ]);
    expect(ranking[0]).toMatchObject({ exact: 1, outcome: 1, scored: 2, isMe: false });
    expect(ranking[1]).toMatchObject({ isMe: true, scored: 2 });

    // Palpite de outro campeonato não conta neste bolão.
    const other = (await finishedMatches(app)).find((m) => m.competition !== "BSA");
    if (other) {
      await guess(app, caio.user, other, other.homeScore!, other.awayScore!);
      const again = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(caio.token) })).json().data.ranking;
      expect(again.find((r: { name: string }) => r.name === "caio").points).toBe(0);
    }

    // A lista de palpites também mostra os pontos.
    const list = (await app.inject({ url: `/api/predictions?matchId=${m1.id}`, headers: auth(nando.token) })).json().data as Prediction[];
    expect(list.find((p) => p.mine)?.points).toBe(3);
  });

  it("ranking guarda o placar dos jogos encerrados e usa o que está no banco", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    const [m1] = (await finishedMatches(app)).filter((m) => m.competition === "BSA");
    await guess(app, nando.user, m1, m1.homeScore!, m1.awayScore!);

    const first = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(nando.token) })).json().data.ranking;
    expect(first[0].points).toBe(3);
    const saved = await app.store.results.getMany([m1.id]);
    expect(saved.get(m1.id)).toEqual({
      matchId: m1.id,
      competition: "BSA",
      homeScore: m1.homeScore,
      awayScore: m1.awayScore,
      round: m1.round,
    });

    // Jogo que a fonte não lista mais: vale o placar guardado.
    const fake = { ...m1, id: "jogo-guardado" };
    await app.store.results.save([{ matchId: fake.id, competition: "BSA", homeScore: 2, awayScore: 0, round: m1.round }]);
    await guess(app, nando.user, fake, 2, 0);
    const second = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(nando.token) })).json().data.ranking;
    expect(second[0]).toMatchObject({ points: 6, exact: 2, scored: 2 });
  });

  it("placar salvo sem rodada (antes do ranking por rodada) é completado pela fonte", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    const [m1] = (await finishedMatches(app)).filter((m) => m.competition === "BSA");
    await app.store.results.save([{ matchId: m1.id, competition: "BSA", homeScore: m1.homeScore!, awayScore: m1.awayScore!, round: null }]);
    await guess(app, nando.user, m1, m1.homeScore!, m1.awayScore!);

    const detail = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(nando.token) })).json().data as GroupDetail;
    expect(detail.rounds.map((r) => r.round)).toEqual([m1.round]);
    expect((await app.store.results.getMany([m1.id])).get(m1.id)?.round).toBe(m1.round);
  });

  it("ranking por rodada: cada rodada conta só os seus jogos", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const ana = await login("ana@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(ana.token) });

    // O mock só tem jogos encerrados de uma rodada: o jogo da rodada anterior fica guardado no banco.
    const late = (await finishedMatches(app)).find((m) => m.competition === "BSA" && m.round > 1)!;
    const early = { ...late, id: "jogo-rodada-anterior", round: late.round - 1, homeScore: 1, awayScore: 1 };
    await app.store.results.save([
      { matchId: early.id, competition: "BSA", homeScore: 1, awayScore: 1, round: early.round },
    ]);

    // Nando acerta o placar do jogo antigo; Ana acerta o do jogo mais recente.
    await guess(app, nando.user, early, early.homeScore!, early.awayScore!);
    await guess(app, ana.user, late, late.homeScore!, late.awayScore!);

    const detail = (await app.inject({ url: `/api/groups/${group.id}`, headers: auth(nando.token) })).json().data as GroupDetail;
    expect(detail.rounds.map((r) => r.round)).toEqual([late.round, early.round]);

    const [lateRound, earlyRound] = detail.rounds;
    expect(lateRound.ranking[0]).toMatchObject({ name: "ana", points: 3, position: 1 });
    expect(lateRound.ranking.find((r) => r.name === "nando")).toMatchObject({ points: 0, scored: 0, isMe: true });
    expect(earlyRound.ranking[0]).toMatchObject({ name: "nando", points: 3, position: 1 });

    // No geral os dois empatam com 3 pontos e 1 exato: dividem o 1º lugar.
    expect(detail.ranking.map((r) => r.position)).toEqual([1, 1]);
  });

  it("renomear: só o dono, com as mesmas regras de nome", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const ana = await login("ana@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(ana.token) });

    const rename = (token: string | null, name: unknown) =>
      app.inject({
        method: "PATCH",
        url: `/api/groups/${group.id}`,
        headers: token ? auth(token) : {},
        payload: { name },
      });

    expect((await rename(null, "Sem conta")).statusCode).toBe(401);
    expect((await rename(ana.token, "Bolão da Ana")).statusCode).toBe(403);
    expect((await rename(nando.token, "ab")).statusCode).toBe(400);
    expect((await rename(nando.token, "x".repeat(41))).statusCode).toBe(400);

    const ok = await rename(nando.token, "  Bolão dos amigos  ");
    expect(ok.statusCode).toBe(200);
    const renamed = ok.json().data as GroupDetail;
    expect(renamed).toMatchObject({ name: "Bolão dos amigos", inviteCode: group.inviteCode, memberCount: 2 });

    // O convite continua o mesmo e já mostra o nome novo.
    const invite = (await app.inject({ url: `/api/groups/invite/${group.inviteCode}` })).json().data;
    expect(invite.name).toBe("Bolão dos amigos");

    // Quem não é membro não descobre o bolão pelo id.
    const caio = await login("caio@gmail.com");
    expect((await rename(caio.token, "Invasão")).statusCode).toBe(404);
  });

  it("sair e excluir: o dono não sai, só o dono exclui", async () => {
    const { app, login, createGroup } = await setup();
    const nando = await login("nando@gmail.com");
    const ana = await login("ana@gmail.com");
    const group = (await createGroup(nando.token)).json().data as GroupDetail;
    await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(ana.token) });

    const leave = (token: string) => app.inject({ method: "DELETE", url: `/api/groups/${group.id}/members/me`, headers: auth(token) });
    const remove = (token: string) => app.inject({ method: "DELETE", url: `/api/groups/${group.id}`, headers: auth(token) });

    expect((await leave(nando.token)).statusCode).toBe(403);
    expect((await remove(ana.token)).statusCode).toBe(403);
    expect((await leave(ana.token)).statusCode).toBe(204);
    expect((await app.inject({ url: `/api/groups/${group.id}`, headers: auth(ana.token) })).statusCode).toBe(404);
    expect((await remove(nando.token)).statusCode).toBe(204);
    expect((await app.inject({ url: "/api/groups", headers: auth(nando.token) })).json().data).toEqual([]);
  });
});

describe("limites e código", () => {
  it(`bolão aceita no máximo ${MAX_MEMBERS} pessoas`, async () => {
    const app = await createApp({ env, logger: false, verifyGoogle: fakeGoogle });
    apps.push(app);
    const login = async (email: string) =>
      (await app.inject({ method: "POST", url: "/api/auth/google", payload: { credential: email } })).json().data.token as string;
    const owner = await login("dono@gmail.com");
    const group = (await app.inject({ method: "POST", url: "/api/groups", headers: auth(owner), payload: { name: "Lotado" } })).json().data;
    for (let i = 1; i < MAX_MEMBERS; i++) {
      const token = await login(`p${i}@gmail.com`);
      await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(token) });
    }
    const extra = await login("extra@gmail.com");
    const res = await app.inject({ method: "POST", url: `/api/groups/invite/${group.inviteCode}/join`, headers: auth(extra) });
    expect(res.statusCode).toBe(403);
  });

  it("código de convite usa só letras e números fáceis de ler", () => {
    for (let i = 0; i < 200; i++) expect(newInviteCode()).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
  });
});
