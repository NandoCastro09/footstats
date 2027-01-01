import { randomUUID } from "node:crypto";
import type { GroupRecord, PredictionRecord, UserRecord } from "../types.js";
import type { DuplicateQuery, GoogleProfile, MatchResult, Store } from "./types.js";

export function createMemoryStore(): Store {
  const predictions = new Map<string, PredictionRecord>();
  const users = new Map<string, UserRecord>();
  const groups = new Map<string, GroupRecord>();
  /** groupId -> (userId -> data de entrada) */
  const members = new Map<string, Map<string, string>>();
  const results = new Map<string, MatchResult>();
  const withCount = (group: GroupRecord) => ({ ...group, memberCount: members.get(group.id)?.size ?? 0 });

  const isDuplicate = (p: PredictionRecord, query: DuplicateQuery) =>
    p.id !== query.ignoreId && p.matchId === query.matchId && p.userId === query.userId;

  return {
    kind: "memory",

    predictions: {
      async list(matchId) {
        return [...predictions.values()]
          .filter((p) => !matchId || p.matchId === matchId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((p) => ({ ...p }));
      },
      async listByUsers(userIds) {
        const wanted = new Set(userIds);
        return [...predictions.values()]
          .filter((p) => p.userId !== null && wanted.has(p.userId))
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

    groups: {
      async create(group) {
        groups.set(group.id, { ...group });
        members.set(group.id, new Map([[group.ownerId, group.createdAt]]));
      },
      async get(id) {
        const group = groups.get(id);
        return group ? withCount(group) : null;
      },
      async findByInviteCode(code) {
        const group = [...groups.values()].find((g) => g.inviteCode === code);
        return group ? withCount(group) : null;
      },
      async listForUser(userId) {
        return [...groups.values()]
          .filter((g) => members.get(g.id)?.has(userId))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(withCount);
      },
      async addMember(groupId, userId) {
        const list = members.get(groupId);
        if (list && !list.has(userId)) list.set(userId, new Date().toISOString());
      },
      async removeMember(groupId, userId) {
        return members.get(groupId)?.delete(userId) ?? false;
      },
      async isMember(groupId, userId) {
        return members.get(groupId)?.has(userId) ?? false;
      },
      async members(groupId) {
        const list = [...(members.get(groupId)?.entries() ?? [])].sort((a, b) => a[1].localeCompare(b[1]));
        return list.map(([userId]) => users.get(userId)).filter((u): u is UserRecord => !!u).map((u) => ({ ...u }));
      },
      async rename(id, name) {
        const group = groups.get(id);
        if (group) group.name = name;
      },
      async remove(id) {
        groups.delete(id);
        members.delete(id);
      },
      async clear() {
        groups.clear();
        members.clear();
      },
    },

    results: {
      async getMany(matchIds) {
        const found = new Map<string, MatchResult>();
        for (const id of matchIds) {
          const result = results.get(id);
          if (result) found.set(id, { ...result });
        }
        return found;
      },
      async save(list) {
        for (const r of list) results.set(r.matchId, { ...r });
      },
      async clear() {
        results.clear();
      },
    },

    async close() {},
  };
}
