import { Router } from "express";
import { getAllIntegrationsStatus } from "../services/integrationsService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const data = await getAllIntegrationsStatus();
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
