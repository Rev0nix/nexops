import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { config } from "./config/env.js";
import { AppError, errorHandler } from "./middleware/errorHandler.js";
import { metricsMiddleware } from "./middleware/metricsMiddleware.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { requestLogger } from "./middleware/requestLogger.js";
import apiV1Router from "./routes/apiV1Router.js";
import healthRoutes from "./routes/healthRoutes.js";
import { getMetricsRegistry, getPrometheusText } from "./services/metricsService.js";

export function createApp(options = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  if (typeof options.metricsInternalOnly === "boolean") {
    app.set("metricsInternalOnly", options.metricsInternalOnly);
  }
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(
          new AppError(`CORS origin not allowed: ${origin}`, {
            statusCode: 403,
            code: "CORS_FORBIDDEN"
          })
        );
      },
      credentials: true
    })
  );

  app.use(
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) =>
        config.NODE_ENV === "test" ||
        req.path === "/health" ||
        req.path === "/ready" ||
        req.path === "/metrics"
    })
  );

  app.use(express.json({ limit: "256kb" }));
  app.use(requestLogger);
  app.use(metricsMiddleware);

  app.use("/", healthRoutes);
  app.use("/api/v1", apiV1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export function createMetricsApp() {
  const metricsApp = express();
  metricsApp.disable("x-powered-by");
  metricsApp.get("/metrics", async (_req, res, next) => {
    try {
      res.set("Content-Type", getMetricsRegistry().contentType);
      const metricsText = await getPrometheusText();
      res.status(200).send(metricsText);
    } catch (err) {
      next(err);
    }
  });
  metricsApp.use(notFoundHandler);
  metricsApp.use(errorHandler);
  return metricsApp;
}
