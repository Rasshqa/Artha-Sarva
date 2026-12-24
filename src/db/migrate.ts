import fs from "node:fs";
import path from "node:path";
import { closePool, getDatabaseUrl, getPool, withTransaction } from "./pool";

const migratedUrls = new Set<string>();
let inflightMigration: Promise<void> | null = null;

function getMigrationsDir(): string {
  return path.join(process.cwd(), "src", "db", "migrations");
}

export async function runMigrations(): Promise<void> {
  const migrationsDir = getMigrationsDir();
  if (!fs.existsSync(migrationsDir)) {
    const res = await getPool().query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM schema_migrations",
    );
    if ((res.rows[0]?.count ?? 0) > 0) {
      migratedUrls.add(getDatabaseUrl());
      return;
    }
    throw new Error(
      `Migrations directory not found at ${migrationsDir} and database has no applied migrations`,
    );
  }
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(724901)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const appliedRes = await client.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations",
    );
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING",
        [file],
      );
    }
  });

  migratedUrls.add(getDatabaseUrl());
}

export async function ensureMigrated(): Promise<void> {
  const url = getDatabaseUrl();
  if (migratedUrls.has(url)) return;

  if (!inflightMigration) {
    inflightMigration = runMigrations().finally(() => {
      inflightMigration = null;
    });
  }
  await inflightMigration;
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log("Migrations applied cleanly.");
      await closePool();
    })
    .catch(async (err) => {
      console.error("Migration failed:", err);
      await closePool();
      process.exit(1);
    });
}
