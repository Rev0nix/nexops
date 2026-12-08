import { createApp, createMetricsApp } from "./app.js";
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
      databaseConfigured: Boolean(config.effectiveDatabaseUrl),
      metricsInternalOnly: config.METRICS_INTERNAL_ONLY
    },
    "NexOps backend server listening"
  );
});

let metricsServer = null;
if (config.METRICS_PORT > 0 && config.METRICS_PORT !== config.PORT) {
  metricsServer = createMetricsApp().listen(config.METRICS_PORT, () => {
    logger.info(
      { metricsPort: config.METRICS_PORT },
      "NexOps internal Prometheus metrics listener started"
    );
  });
}

function closeHttpServer(srv) {
  if (!srv) return Promise.resolve();
  return new Promise((resolve, reject) => {
    srv.close((err) => (err ? reject(err) : resolve()));
  });
}

async function shutdown(signal) {
  logger.info({ signal }, "Received shutdown signal, closing HTTP server and DB pool");

  const forceTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  try {
    await Promise.all([closeHttpServer(server), closeHttpServer(metricsServer)]);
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
