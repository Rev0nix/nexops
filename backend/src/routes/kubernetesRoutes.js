import { Router } from "express";
import { getKubernetesOverview } from "../services/kubernetesService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const kubernetes = await getKubernetesOverview();
    res.status(200).json({
      timestamp: new Date().toISOString(),
      ...kubernetes
    });
  } catch (err) {
    next(err);
  }
});

export default router;
