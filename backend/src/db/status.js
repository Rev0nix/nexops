import { getMigrationSummary } from "./migrator.js";
import { checkConnection, getPool } from "./pool.js";

export async function getDatabaseStatus() {
  const conn = await checkConnection();
  if (!conn.connected) {
    return {
      status: conn.status,
      configured: conn.configured,
      connected: false,
      engine: "postgresql",
      message: conn.message
    };
  }

  try {
    const migrationInfo = await getMigrationSummary(getPool());
    return {
      status: "up",
      configured: true,
      connected: true,
      engine: "postgresql",
      databaseName: conn.databaseName,
      migrations: {
        initialized: migrationInfo.initialized,
        appliedCount: migrationInfo.appliedCount,
        pendingCount: migrationInfo.pendingCount
      },
      message: "Connected to PostgreSQL"
    };
  } catch {
    return {
      status: "up",
      configured: true,
      connected: true,
      engine: "postgresql",
      databaseName: conn.databaseName,
      migrations: { initialized: false, appliedCount: 0, pendingCount: null },
      message: "Connected to PostgreSQL (migrations table not yet initialized)"
    };
  }
}
