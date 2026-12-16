import { randomUUID } from "node:crypto";
import type { PredictionRecord, UserRecord } from "../types.js";
import type { DuplicateQuery, GoogleProfile, Store } from "./types.js";

export function createMemoryStore(): Store {
  const predictions = new Map<string, PredictionRecord>();
  const users = new Map<string, UserRecord>();

  const isDuplicate = (p: PredictionRecord, query: DuplicateQuery) =>
    p.id !== query.ignoreId &&
    p.matchId === query.matchId &&
    (p.email === query.email || (query.userId !== null && p.userId === query.userId));

  return {
    kind: "memory",

    predictions: {
      async list(matchId) {
        return [...predictions.values()]
          .filter((p) => !matchId || p.matchId === matchId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((p) => ({ ...p }));
      },
      async get(id) {
        const record = predictions.get(id);
        return record ? { ...record } : null;
      },
      async insert(record) {
        predictions.set(record.id, { ...record });
      },
      async update(record) {
        predictions.set(record.id, { ...record });
      },
      async remove(id) {
        return predictions.delete(id);
      },
      async hasDuplicate(query) {
        return [...predictions.values()].some((p) => isDuplicate(p, query));
      },
      async clear() {
        predictions.clear();
      },
    },

    users: {
      async upsertGoogle(profile: GoogleProfile) {
        const current = [...users.values()].find((u) => u.googleSub === profile.googleSub);
        const user: UserRecord = current
          ? { ...current, ...profile }
          : { id: randomUUID(), ...profile, createdAt: new Date().toISOString() };
        users.set(user.id, user);
        return { ...user };
      },
      async findById(id) {
        const user = users.get(id);
        return user ? { ...user } : null;
      },
      async clear() {
        users.clear();
      },
    },

    async close() {},
  };
}
