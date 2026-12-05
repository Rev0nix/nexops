import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { closePool } from "./db/pool.js";
import { logger } from "./services/logger.js";

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(
    {
      port: config.PORT,
      env: config.NODE_ENV,
      corsOrigins: config.corsOrigins,
      databaseConfigured: Boolean(config.effectiveDatabaseUrl)
    },
    "CloudOps backend server listening"
  );
});

async function shutdown(signal) {
  logger.info({ signal }, "Received shutdown signal, closing HTTP server and DB pool");

  const forceTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  try {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closePool();
    logger.info("HTTP server and database pool closed cleanly");
    process.exit(0);
  } catch (err) {
    logger.error({ err }, "Error during graceful shutdown");
    process.exit(1);
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
