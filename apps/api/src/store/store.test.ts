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
