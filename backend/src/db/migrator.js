import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MIGRATIONS_DIR = path.join(__dirname, "migrations");

const MIGRATION_LOCK_ID = 48291042;

function sha256(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

export function loadMigrationFiles(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  return fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, "utf8");
      const version = file.split("_")[0];
      return {
        version,
        name: file,
        checksum: sha256(sql),
        sql
      };
    });
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      name TEXT NOT NULL,
      checksum VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function getMigrationSummary(pool, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const files = loadMigrationFiles(migrationsDir);
  const tableCheck = await pool.query(
    "SELECT to_regclass('public.schema_migrations') AS table_name"
  );

  if (!tableCheck.rows[0]?.table_name) {
    return {
      initialized: false,
      appliedCount: 0,
      pendingCount: files.length,
      applied: [],
      pending: files.map((f) => ({ version: f.version, name: f.name }))
    };
  }

  const appliedRes = await pool.query(
    "SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version ASC"
  );
  const appliedMap = new Map(appliedRes.rows.map((r) => [r.version, r]));

  const pending = files
    .filter((f) => !appliedMap.has(f.version))
    .map((f) => ({ version: f.version, name: f.name }));

  return {
    initialized: true,
    appliedCount: appliedRes.rows.length,
    pendingCount: pending.length,
    applied: appliedRes.rows,
    pending
  };
}

export async function runMigrations(pool, migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const files = loadMigrationFiles(migrationsDir);
  const client = await pool.connect();

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await ensureMigrationsTable(client);

    const existingRes = await client.query(
      "SELECT version, name, checksum FROM schema_migrations ORDER BY version ASC"
    );
    const existingMap = new Map(existingRes.rows.map((row) => [row.version, row]));

    const appliedNow = [];
    const skipped = [];

    for (const migration of files) {
      const existing = existingMap.get(migration.version);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration ${migration.name}`
          );
        }
        skipped.push(migration.name);
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(migration.sql);
        await client.query(
          "INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)",
          [migration.version, migration.name, migration.checksum]
        );
        await client.query("COMMIT");
        appliedNow.push(migration.name);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    return {
      total: files.length,
      applied: appliedNow,
      skipped
    };
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]);
    } catch {
      // ignore unlock errors if connection closed
    }
    client.release();
  }
}
