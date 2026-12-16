import pg from "pg";
import { createMemoryStore } from "./memory.js";
import { createPostgresStore, migrate } from "./postgres.js";
import type { Store } from "./types.js";

export type { Store } from "./types.js";
export { createMemoryStore } from "./memory.js";
export { createPostgresStore, migrate } from "./postgres.js";

/** Postgres quando há DATABASE_URL; senão, memória (os dados somem quando a API reinicia). */
export async function createStore(databaseUrl: string | undefined): Promise<Store> {
  if (!databaseUrl) return createMemoryStore();

  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(databaseUrl);
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    // Bancos gerenciados (Neon, Supabase, Render) exigem SSL, com certificado conferido;
    // o Postgres local não usa SSL.
    ssl: local ? false : true,
    max: 5,
  });
  await migrate(pool);
  return createPostgresStore(pool);
}
