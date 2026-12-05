import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { logger } from "./services/logger.js";

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(
    {
      port: config.PORT,
      env: config.NODE_ENV,
      corsOrigins: config.corsOrigins
    },
    "CloudOps backend server listening"
  );
});

function shutdown(signal) {
  logger.info({ signal }, "Received shutdown signal, closing HTTP server");
  server.close((err) => {
    if (err) {
      logger.error({ err }, "Error while closing HTTP server");
      process.exit(1);
    }
    logger.info("HTTP server closed cleanly");
    process.exit(0);
  });

  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
