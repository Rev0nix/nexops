import { Router } from "express";
import { getDockerOverview } from "../services/dockerService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const docker = await getDockerOverview();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...docker
    });
  } catch (err) {
    next(err);
  }
});

export default router;
