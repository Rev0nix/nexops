import { Router } from "express";
import {
  getMonitoringAlerts,
  getMonitoringCluster,
  getMonitoringData,
  getMonitoringMetrics,
  getMonitoringStatus,
  getMonitoringTargets
} from "../services/monitoringService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const monitoring = await getMonitoringData();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...monitoring
    });
  } catch (err) {
    next(err);
  }
});

router.get("/status", async (_req, res, next) => {
  try {
    const status = await getMonitoringStatus();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...status
    });
  } catch (err) {
    next(err);
  }
});

router.get("/targets", async (req, res, next) => {
  try {
    const targets = await getMonitoringTargets({ state: req.query.state });
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...targets
    });
  } catch (err) {
    next(err);
  }
});

router.get("/cluster", async (_req, res, next) => {
  try {
    const cluster = await getMonitoringCluster();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...cluster
    });
  } catch (err) {
    next(err);
  }
});

router.get("/metrics", async (req, res, next) => {
  try {
    const metrics = await getMonitoringMetrics({ window: req.query.window });
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...metrics
    });
  } catch (err) {
    next(err);
  }
});

router.get("/alerts", async (_req, res, next) => {
  try {
    const alerts = await getMonitoringAlerts();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...alerts
    });
  } catch (err) {
    next(err);
  }
});

export default router;
