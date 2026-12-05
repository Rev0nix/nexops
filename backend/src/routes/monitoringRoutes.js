import { Router } from "express";
import { getMonitoringData } from "../services/monitoringService.js";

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

export default router;
