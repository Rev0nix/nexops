import pg from "pg";
import { config } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../services/logger.js";

const { Pool } = pg;

let activePool = null;
let overridePool = null;

const UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "57P01",
  "57P02",
  "57P03",
  "08001",
  "08003",
  "08006"
]);

export function mapDatabaseError(err) {
  if (err instanceof AppError) {
    return err;
  }

  const code = err?.code;
  if (code === "23505") {
    return new AppError("A record with these unique fields already exists.", {
      statusCode: 409,
      code: "DUPLICATE_RECORD"
    });
  }
  if (code === "23503") {
    return new AppError(
      "Referenced resource does not exist or cannot be modified due to existing references.",
      {
        statusCode: 400,
        code: "FOREIGN_KEY_VIOLATION"
      }
    );
  }
  if (code === "23514" || code === "23502") {
    return new AppError("Input violates database integrity constraints.", {
      statusCode: 400,
      code: "CONSTRAINT_VIOLATION"
    });
  }
  if (code === "22P02") {
    return new AppError("Invalid identifier format.", {
      statusCode: 400,
      code: "INVALID_IDENTIFIER"
    });
  }

  if (
    UNAVAILABLE_CODES.has(code) ||
    /timeout|terminated unexpectedly|connection/i.test(err?.message || "")
  ) {
    return new AppError("PostgreSQL database is currently unavailable.", {
      statusCode: 503,
      code: "DATABASE_UNAVAILABLE"
    });
  }

  return new AppError("A database error occurred while processing the request.", {
    statusCode: 500,
    code: "DATABASE_ERROR"
  });
}

export function createPool(connectionString = config.effectiveDatabaseUrl) {
  if (!connectionString) {
    return null;
  }

  const pool = new Pool({
    connectionString,
    max: config.DB_POOL_MAX,
    connectionTimeoutMillis: config.DB_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: config.DB_IDLE_TIMEOUT_MS,
    statement_timeout: config.DB_STATEMENT_TIMEOUT_MS
  });

  pool.on("error", (err) => {
    logger.error({ code: err?.code }, "Unexpected PostgreSQL pool error");
  });

  return pool;
}

export function getPool() {
  if (overridePool !== undefined && overridePool !== null) {
    return overridePool;
  }
  if (overridePool === null && activePool === null && !config.effectiveDatabaseUrl) {
    return null;
  }
  if (!activePool && config.effectiveDatabaseUrl) {
    activePool = createPool(config.effectiveDatabaseUrl);
  }
  return activePool;
}

export function setPoolForTesting(pool) {
  overridePool = pool;
}

export function clearTestPool() {
  overridePool = undefined;
}

export async function query(text, params = [], client = null) {
  const executor = client || getPool();
  if (!executor) {
    throw new AppError("PostgreSQL database is not configured.", {
      statusCode: 503,
      code: "DATABASE_NOT_CONFIGURED"
    });
  }

  try {
    return await executor.query(text, params);
  } catch (err) {
    logger.warn(
      { pgCode: err?.code, detail: err?.constraint || err?.table || undefined },
      "Database query failed"
    );
    throw mapDatabaseError(err);
  }
}

export async function withTransaction(fn) {
  const pool = getPool();
  if (!pool) {
    throw new AppError("PostgreSQL database is not configured.", {
      statusCode: 503,
      code: "DATABASE_NOT_CONFIGURED"
    });
  }

  let client;
  try {
    client = await pool.connect();
  } catch (err) {
    throw mapDatabaseError(err);
  }

  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      logger.error({ pgCode: rollbackErr?.code }, "Transaction rollback failed");
    }
    throw mapDatabaseError(err);
  } finally {
    client.release();
  }
}

export async function checkConnection() {
  const pool = getPool();
  if (!pool) {
    return {
      configured: false,
      connected: false,
      status: "not_configured",
      message: "DATABASE_URL / POSTGRES_* connection settings are not configured."
    };
  }

  try {
    const res = await pool.query(
      "SELECT 1 AS ok, current_database() AS database_name"
    );
    return {
      configured: true,
      connected: true,
      status: "up",
      databaseName: res.rows[0]?.database_name || null,
      message: "Connected to PostgreSQL"
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      status: "unavailable",
      errorCode: err?.code || "CONNECTION_ERROR",
      message: "Unable to connect to PostgreSQL server."
    };
  }
}

export async function closePool() {
  if (activePool) {
    const poolToClose = activePool;
    activePool = null;
    await poolToClose.end();
  }
}
