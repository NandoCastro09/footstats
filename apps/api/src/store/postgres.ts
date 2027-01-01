import { randomUUID } from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import type { GroupRecord, PredictionRecord, UserRecord } from "../types.js";
import type { GroupWithCount, MatchResult, Store } from "./types.js";

// Cria as tabelas se ainda não existirem. Roda toda vez que a API sobe; é seguro repetir.
// Para mudar uma tabela no futuro, acrescente um novo comando no fim desta lista.
const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    picture_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS predictions (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    match_id TEXT NOT NULL,
    home_goals INTEGER NOT NULL,
    away_goals INTEGER NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS predictions_match_idx ON predictions (match_id)`,
  `CREATE INDEX IF NOT EXISTS predictions_user_idx ON predictions (user_id)`,
  // Fase 2: bolões. "groups" é palavra reservada no SQL, por isso user_groups.
  `CREATE TABLE IF NOT EXISTS user_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    competition TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS group_members (
    group_id TEXT NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (group_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members (user_id)`,
  // Fase 3: placar dos jogos encerrados, para o ranking não depender da fonte a cada abertura.
  `CREATE TABLE IF NOT EXISTS match_results (
    match_id TEXT PRIMARY KEY,
    competition TEXT NOT NULL,
    home_score SMALLINT NOT NULL,
    away_score SMALLINT NOT NULL,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Ranking por rodada: a rodada de cada jogo encerrado. Placares antigos ficam com NULL e são completados.
  `ALTER TABLE match_results ADD COLUMN IF NOT EXISTS round SMALLINT`,
];

export async function migrate(pool: Pool) {
  for (const sql of MIGRATIONS) await pool.query(sql);
}

const iso = (value: unknown) => new Date(value as string | Date).toISOString();

function toPrediction(row: QueryResultRow): PredictionRecord {
  return {
    id: row.id,
    userId: row.user_id ?? null,
    name: row.name,
    email: row.email,
    matchId: row.match_id,
    homeGoals: Number(row.home_goals),
    awayGoals: Number(row.away_goals),
    comment: row.comment ?? "",
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function toUser(row: QueryResultRow): UserRecord {
  return {
    id: row.id,
    googleSub: row.google_sub,
    email: row.email,
    name: row.name,
    pictureUrl: row.picture_url ?? null,
    createdAt: iso(row.created_at),
  };
}

function toGroup(row: QueryResultRow): GroupWithCount {
  const group: GroupRecord = {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    ownerId: row.owner_id,
    competition: row.competition,
    createdAt: iso(row.created_at),
  };
  return { ...group, memberCount: Number(row.member_count ?? 0) };
}

// Bolão com o número de membros, numa consulta só.
const groupQuery = (where: string, order = "") => `
  SELECT g.id, g.name, g.invite_code, g.owner_id, g.competition, g.created_at,
         count(m.user_id) AS member_count
  FROM user_groups g LEFT JOIN group_members m ON m.group_id = g.id
  WHERE ${where}
  GROUP BY g.id, g.name, g.invite_code, g.owner_id, g.competition, g.created_at
  ${order}`;

export function createPostgresStore(pool: Pool): Store {
  return {
    kind: "postgres",

    predictions: {
      async list(matchId) {
        const { rows } = matchId
          ? await pool.query(
              "SELECT * FROM predictions WHERE match_id = $1 ORDER BY created_at DESC",
              [matchId]
            )
          : await pool.query("SELECT * FROM predictions ORDER BY created_at DESC");
        return rows.map(toPrediction);
      },
      async listByUsers(userIds) {
        if (userIds.length === 0) return [];
        const placeholders = userIds.map((_, i) => `$${i + 1}`).join(", ");
        const { rows } = await pool.query(
          `SELECT * FROM predictions WHERE user_id IN (${placeholders}) ORDER BY created_at DESC`,
          userIds
        );
        return rows.map(toPrediction);
      },
      async get(id) {
        const { rows } = await pool.query("SELECT * FROM predictions WHERE id = $1", [id]);
        return rows[0] ? toPrediction(rows[0]) : null;
      },
      async insert(p) {
        await pool.query(
          `INSERT INTO predictions
            (id, user_id, name, email, match_id, home_goals, away_goals, comment, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [p.id, p.userId, p.name, p.email, p.matchId, p.homeGoals, p.awayGoals, p.comment, p.createdAt, p.updatedAt]
        );
      },
      async update(p) {
        await pool.query(
          `UPDATE predictions
           SET name = $2, email = $3, match_id = $4, home_goals = $5, away_goals = $6,
               comment = $7, updated_at = $8
           WHERE id = $1`,
          [p.id, p.name, p.email, p.matchId, p.homeGoals, p.awayGoals, p.comment, p.updatedAt]
        );
      },
      async remove(id) {
        const result = await pool.query("DELETE FROM predictions WHERE id = $1", [id]);
        return (result.rowCount ?? 0) > 0;
      },
      async hasDuplicate({ matchId, userId, ignoreId }) {
        const { rows } = await pool.query(
          "SELECT id FROM predictions WHERE match_id = $1 AND user_id = $2 AND id <> $3 LIMIT 1",
          [matchId, userId, ignoreId ?? ""]
        );
        return rows.length > 0;
      },
      async clear() {
        await pool.query("DELETE FROM predictions");
      },
    },

    users: {
      async upsertGoogle(profile) {
        const { rows } = await pool.query(
          `INSERT INTO users (id, google_sub, email, name, picture_url, created_at)
           VALUES ($1, $2, $3, $4, $5, now())
           ON CONFLICT (google_sub) DO UPDATE
             SET email = EXCLUDED.email, name = EXCLUDED.name, picture_url = EXCLUDED.picture_url
           RETURNING *`,
          [randomUUID(), profile.googleSub, profile.email, profile.name, profile.pictureUrl]
        );
        return toUser(rows[0]);
      },
      async findById(id) {
        const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
        return rows[0] ? toUser(rows[0]) : null;
      },
      async clear() {
        await pool.query("DELETE FROM predictions WHERE user_id IS NOT NULL");
        await pool.query("DELETE FROM group_members");
        await pool.query("DELETE FROM user_groups");
        await pool.query("DELETE FROM users");
      },
    },

    groups: {
      async create(g) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query(
            `INSERT INTO user_groups (id, name, invite_code, owner_id, competition, created_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [g.id, g.name, g.inviteCode, g.ownerId, g.competition, g.createdAt]
          );
          await client.query(
            "INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1, $2, $3)",
            [g.id, g.ownerId, g.createdAt]
          );
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
      async get(id) {
        const { rows } = await pool.query(groupQuery("g.id = $1"), [id]);
        return rows[0] ? toGroup(rows[0]) : null;
      },
      async findByInviteCode(code) {
        const { rows } = await pool.query(groupQuery("g.invite_code = $1"), [code]);
        return rows[0] ? toGroup(rows[0]) : null;
      },
      async listForUser(userId) {
        const { rows } = await pool.query(
          groupQuery(
            "g.id IN (SELECT group_id FROM group_members WHERE user_id = $1)",
            "ORDER BY g.created_at DESC"
          ),
          [userId]
        );
        return rows.map(toGroup);
      },
      async addMember(groupId, userId) {
        await pool.query(
          `INSERT INTO group_members (group_id, user_id, joined_at) VALUES ($1, $2, now())
           ON CONFLICT (group_id, user_id) DO NOTHING`,
          [groupId, userId]
        );
      },
      async removeMember(groupId, userId) {
        const result = await pool.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [
          groupId,
          userId,
        ]);
        return (result.rowCount ?? 0) > 0;
      },
      async isMember(groupId, userId) {
        const { rows } = await pool.query(
          "SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2",
          [groupId, userId]
        );
        return rows.length > 0;
      },
      async members(groupId) {
        const { rows } = await pool.query(
          `SELECT u.* FROM group_members m JOIN users u ON u.id = m.user_id
           WHERE m.group_id = $1 ORDER BY m.joined_at`,
          [groupId]
        );
        return rows.map(toUser);
      },
      async rename(id, name) {
        await pool.query("UPDATE user_groups SET name = $2 WHERE id = $1", [id, name]);
      },
      async remove(id) {
        await pool.query("DELETE FROM user_groups WHERE id = $1", [id]);
      },
      async clear() {
        await pool.query("DELETE FROM group_members");
        await pool.query("DELETE FROM user_groups");
      },
    },

    results: {
      async getMany(matchIds) {
        const found = new Map<string, MatchResult>();
        if (matchIds.length === 0) return found;
        const placeholders = matchIds.map((_, i) => `$${i + 1}`).join(", ");
        const { rows } = await pool.query(
          `SELECT * FROM match_results WHERE match_id IN (${placeholders})`,
          matchIds
        );
        for (const row of rows) {
          found.set(row.match_id, {
            matchId: row.match_id,
            competition: row.competition,
            homeScore: Number(row.home_score),
            awayScore: Number(row.away_score),
            round: row.round === null || row.round === undefined ? null : Number(row.round),
          });
        }
        return found;
      },
      async save(results) {
        for (const r of results) {
          await pool.query(
            `INSERT INTO match_results (match_id, competition, home_score, away_score, round, saved_at)
             VALUES ($1, $2, $3, $4, $5, now())
             ON CONFLICT (match_id) DO UPDATE
               SET competition = EXCLUDED.competition, home_score = EXCLUDED.home_score,
                   away_score = EXCLUDED.away_score, round = EXCLUDED.round, saved_at = now()`,
            [r.matchId, r.competition, r.homeScore, r.awayScore, r.round]
          );
        }
      },
      async clear() {
        await pool.query("DELETE FROM match_results");
      },
    },

    async close() {
      await pool.end();
    },
  };
}
