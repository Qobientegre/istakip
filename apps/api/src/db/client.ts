import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Kaynak koddan (src/db) veya derlenmiş paketten (dist) çalışırken migrasyon klasörünü bulur. */
function findMigrations() {
  if (process.env.MIGRATIONS_DIR) return path.resolve(process.env.MIGRATIONS_DIR);
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [path.resolve(here, "../../drizzle"), path.resolve(here, "../drizzle")];
  return candidates.find(c => existsSync(path.join(c, "meta"))) ?? candidates[0]!;
}
const migrationsFolder = findMigrations();

export interface DbHandle {
  db: Db;
  close(): Promise<void>;
  /** Yalnızca gömülü veritabanında: tüm veri klasörünün sıkıştırılmış (tar.gz) kopyası. */
  dump?: () => Promise<Uint8Array>;
}

/** DATABASE_URL varsa PostgreSQL'e, yoksa gömülü PGlite'a bağlanır ve şemayı günceller. */
export async function openDatabase(opts: { url?: string; pgliteDir?: string | null; migrationsDir?: string }): Promise<DbHandle> {
  const folder = opts.migrationsDir ?? migrationsFolder;
  if (opts.url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: opts.url });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: folder });
    return { db: db as unknown as Db, close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (opts.pgliteDir) mkdirSync(path.dirname(path.resolve(opts.pgliteDir)), { recursive: true });
  const client = opts.pgliteDir ? new PGlite(opts.pgliteDir) : new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: folder });
  return {
    db: db as unknown as Db,
    close: () => client.close(),
    dump: async () => new Uint8Array(await (await client.dumpDataDir("gzip")).arrayBuffer()),
  };
}
