import { Router } from "express";
import { getDatabaseStatus } from "../db/status.js";
import { getInfrastructureStatus } from "../services/infrastructureService.js";

const router = Router();

router.get("/", (_req, res) => {
  const infra = getInfrastructureStatus();
  res.status(200).json({
    timestamp: new Date().toISOString(),
    storage: getDatabaseStatus(),
    ...infra
  });
});

export default router;
