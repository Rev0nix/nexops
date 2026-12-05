import { config } from "../config/env.js";
import { getMigrationSummary, runMigrations } from "./migrator.js";
import { closePool, createPool } from "./pool.js";

async function main() {
  const command = process.argv[2] || "status";

  if (!config.effectiveDatabaseUrl) {
    process.stderr.write(
      "Database connection is not configured. Copy .env.example to .env and set POSTGRES_* or DATABASE_URL.\n"
    );
    process.exit(1);
  }

  const pool = createPool(config.effectiveDatabaseUrl);

  try {
    if (command === "migrate") {
      const result = await runMigrations(pool);
      process.stdout.write(
        `${JSON.stringify({ action: "migrate", ...result }, null, 2)}\n`
      );
    } else if (command === "status") {
      const summary = await getMigrationSummary(pool);
      process.stdout.write(
        `${JSON.stringify({ action: "status", ...summary }, null, 2)}\n`
      );
    } else {
      process.stderr.write(`Unknown command "${command}". Use "migrate" or "status".\n`);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
    await closePool();
  }
}

main().catch((err) => {
  process.stderr.write(`Database CLI error: ${err.message}\n`);
  process.exit(1);
});
