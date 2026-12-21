import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { newDb } from "pg-mem";
import type { Pool } from "pg";
import type { PredictionRecord } from "../types.js";
import { createMemoryStore } from "./memory.js";
import { createPostgresStore, migrate } from "./postgres.js";
import type { Store } from "./types.js";

// O mesmo conjunto de testes roda nas duas implementações: o contrato tem que ser igual.
async function postgresStore(): Promise<Store> {
  // noAstCoverageCheck: o pg-mem reclama do "IF NOT EXISTS" numa tabela que já existe; o Postgres de verdade aceita.
  const db = newDb({ noAstCoverageCheck: true });
  const { Pool: MemPool } = db.adapters.createPg();
  const pool = new MemPool() as unknown as Pool;
  await migrate(pool);
  await migrate(pool); // rodar de novo não pode quebrar
  return createPostgresStore(pool);
}

const record = (overrides: Partial<PredictionRecord> = {}): PredictionRecord => ({
  id: "p1",
  userId: null,
  name: "Nando",
  email: "nando@example.com",
  matchId: "m1",
  homeGoals: 2,
  awayGoals: 1,
  comment: "",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  ...overrides,
});

const google = {
  googleSub: "google-123",
  email: "nando@gmail.com",
  name: "Nando Castro",
  pictureUrl: "https://example.com/foto.png",
};

describe.each([
  ["memória", async () => createMemoryStore()],
  ["postgres", postgresStore],
])("store em %s", (_name, make) => {
  let store: Store;
  beforeEach(async () => {
    store = await make();
  });
  afterAll(async () => store?.close());

  it("guarda, lista do mais novo para o mais antigo e filtra por partida", async () => {
    await store.predictions.insert(record());
    await store.predictions.insert(record({ id: "p2", matchId: "m2", createdAt: "2026-12-02T10:00:00.000Z" }));
    expect((await store.predictions.list()).map((p) => p.id)).toEqual(["p2", "p1"]);
    expect((await store.predictions.list("m1")).map((p) => p.id)).toEqual(["p1"]);
    expect(await store.predictions.get("p1")).toEqual(record());
    expect(await store.predictions.get("nao-existe")).toBeNull();
  });

  it("atualiza e exclui", async () => {
    await store.predictions.insert(record());
    await store.predictions.update(record({ homeGoals: 4, updatedAt: "2026-12-03T10:00:00.000Z" }));
    expect(await store.predictions.get("p1")).toMatchObject({ homeGoals: 4, updatedAt: "2026-12-03T10:00:00.000Z" });
    expect(await store.predictions.remove("p1")).toBe(true);
    expect(await store.predictions.remove("p1")).toBe(false);
  });

  it("acha duplicado pelo e-mail ou pela conta, ignorando o próprio palpite", async () => {
    const user = await store.users.upsertGoogle(google);
    await store.predictions.insert(record({ userId: user.id, email: user.email }));
    const query = { matchId: "m1", email: "outra@example.com", userId: user.id };
    expect(await store.predictions.hasDuplicate(query)).toBe(true);
    expect(await store.predictions.hasDuplicate({ ...query, userId: null, email: user.email })).toBe(true);
    expect(await store.predictions.hasDuplicate({ ...query, ignoreId: "p1" })).toBe(false);
    expect(await store.predictions.hasDuplicate({ ...query, matchId: "m2" })).toBe(false);
    expect(await store.predictions.hasDuplicate({ ...query, userId: null })).toBe(false);
  });

  it("cria a conta no primeiro login e atualiza nos seguintes, com o mesmo id", async () => {
    const first = await store.users.upsertGoogle(google);
    const second = await store.users.upsertGoogle({ ...google, name: "Luiz Fernando" });
    expect(second.id).toBe(first.id);
    expect(second.name).toBe("Luiz Fernando");
    expect(await store.users.findById(first.id)).toMatchObject({ email: google.email, name: "Luiz Fernando" });
    expect(await store.users.findById("nao-existe")).toBeNull();
  });
});

describe.each([
  ["memória", async () => createMemoryStore()],
  ["postgres", postgresStore],
])("bolões em %s", (_name, make) => {
  let store: Store;
  beforeEach(async () => {
    store = await make();
  });
  afterAll(async () => store?.close());

  const group = (ownerId: string, overrides = {}) => ({
    id: "g1",
    name: "Bolão da firma",
    inviteCode: "ABCD2345",
    ownerId,
    competition: "BSA",
    createdAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  });

  it("cria com o dono como membro e acha pelo código", async () => {
    const dono = await store.users.upsertGoogle(google);
    await store.groups.create(group(dono.id));
    expect(await store.groups.get("g1")).toMatchObject({ name: "Bolão da firma", memberCount: 1 });
    expect(await store.groups.findByInviteCode("ABCD2345")).toMatchObject({ id: "g1" });
    expect(await store.groups.findByInviteCode("ZZZZZZZZ")).toBeNull();
    expect(await store.groups.isMember("g1", dono.id)).toBe(true);
  });

  it("entra uma vez só, lista os bolões da pessoa e os membros por ordem de entrada", async () => {
    const dono = await store.users.upsertGoogle(google);
    const ana = await store.users.upsertGoogle({ ...google, googleSub: "sub-ana", email: "ana@gmail.com", name: "Ana" });
    await store.groups.create(group(dono.id));
    await store.groups.create(group(ana.id, { id: "g2", inviteCode: "WXYZ6789", createdAt: "2026-12-21T10:00:00.000Z" }));
    await store.groups.addMember("g1", ana.id);
    await store.groups.addMember("g1", ana.id);

    expect((await store.groups.get("g1"))?.memberCount).toBe(2);
    expect((await store.groups.listForUser(ana.id)).map((g) => g.id)).toEqual(["g2", "g1"]);
    expect((await store.groups.listForUser(dono.id)).map((g) => g.id)).toEqual(["g1"]);
    expect((await store.groups.members("g1")).map((u) => u.name)).toEqual([dono.name, "Ana"]);
  });

  it("sai do bolão e apaga o bolão", async () => {
    const dono = await store.users.upsertGoogle(google);
    const ana = await store.users.upsertGoogle({ ...google, googleSub: "sub-ana", email: "ana@gmail.com", name: "Ana" });
    await store.groups.create(group(dono.id));
    await store.groups.addMember("g1", ana.id);
    expect(await store.groups.removeMember("g1", ana.id)).toBe(true);
    expect(await store.groups.removeMember("g1", ana.id)).toBe(false);
    await store.groups.remove("g1");
    expect(await store.groups.get("g1")).toBeNull();
    expect(await store.groups.listForUser(dono.id)).toEqual([]);
  });

  it("lista os palpites só das contas pedidas", async () => {
    const dono = await store.users.upsertGoogle(google);
    await store.predictions.insert(record({ id: "com-conta", userId: dono.id }));
    await store.predictions.insert(record({ id: "sem-conta", email: "x@example.com" }));
    expect((await store.predictions.listByUsers([dono.id])).map((p) => p.id)).toEqual(["com-conta"]);
    expect(await store.predictions.listByUsers([])).toEqual([]);
  });
});
