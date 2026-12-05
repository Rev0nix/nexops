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

router.get("/ready", (_req, res) => {
  const database = getDatabaseStatus();

  res.status(200).json({
    status: "ready",
    mode: "phase-2-api",
    checks: {
      api: {
        status: "up",
        connected: true
      },
      database
    },
    timestamp: new Date().toISOString()
  });
});

router.get("/metrics", async (_req, res, next) => {
  try {
    res.set("Content-Type", getMetricsRegistry().contentType);
    const metricsText = await getPrometheusText();
    res.status(200).send(metricsText);
  } catch (err) {
    next(err);
  }
});

export default router;
