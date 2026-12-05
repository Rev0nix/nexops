import { Router } from "express";
import { z } from "zod";
import { getDatabaseStatus } from "../db/status.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listActivityQuerySchema = z.object({
  category: z.enum(["deployment", "pipeline", "system", "infrastructure"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30)
});

router.get("/", validate(listActivityQuerySchema, "query"), (req, res) => {
  res.status(200).json({
    timestamp: new Date().toISOString(),
    storage: getDatabaseStatus(),
    filters: req.validated.query,
    items: []
  });
});

export default router;
