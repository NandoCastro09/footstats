import { randomUUID } from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import type { PredictionRecord, UserRecord } from "../types.js";
import type { Store } from "./types.js";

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
      async hasDuplicate({ matchId, email, userId, ignoreId }) {
        const { rows } = await pool.query(
          `SELECT id FROM predictions
           WHERE match_id = $1 AND id <> $2 AND (email = $3 OR (user_id IS NOT NULL AND user_id = $4))
           LIMIT 1`,
          [matchId, ignoreId ?? "", email, userId ?? ""]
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
        await pool.query("DELETE FROM users");
      },
    },

    async close() {
      await pool.end();
    },
  };
}
