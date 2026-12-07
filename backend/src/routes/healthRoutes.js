import { Router } from "express";
import { config } from "../config/env.js";
import { getDatabaseStatus } from "../db/status.js";
import { getMetricsRegistry, getPrometheusText } from "../services/metricsService.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "cloudops-backend",
    version: config.APP_VERSION,
    environment: config.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

router.get("/ready", async (_req, res, next) => {
  try {
    const database = await getDatabaseStatus();
    const isReady = database.connected === true;

    res.status(isReady ? 200 : 503).json({
      status: isReady ? "ready" : "not_ready",
      mode: "postgresql",
      checks: {
        api: {
          status: "up",
          connected: true
        },
        database
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    next(err);
  }
});

router.get("/metrics", async (req, res, next) => {
  try {
    const internalOnly =
      req.app.get("metricsInternalOnly") ?? config.METRICS_INTERNAL_ONLY;
    if (internalOnly) {
      return res.status(403).json({
        error: {
          code: "METRICS_INTERNAL_ONLY",
          message: "Metrics endpoint is restricted to internal Prometheus scraping."
        }
      });
    }
    res.set("Content-Type", getMetricsRegistry().contentType);
    const metricsText = await getPrometheusText();
    return res.status(200).send(metricsText);
  } catch (err) {
    return next(err);
  }
});

export default router;
