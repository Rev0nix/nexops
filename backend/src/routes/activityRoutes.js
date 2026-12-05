import { Router } from "express";
import { z } from "zod";
import { listActivityEvents } from "../db/repositories/activityRepository.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listActivityQuerySchema = z.object({
  category: z
    .enum(["deployment", "pipeline", "system", "infrastructure", "service"])
    .optional(),
  severity: z.enum(["info", "warning", "error"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

router.get("/", validate(listActivityQuerySchema, "query"), async (req, res, next) => {
  try {
    const filters = req.validated.query;
    const result = await listActivityEvents(filters);

    res.status(200).json({
      timestamp: new Date().toISOString(),
      storage: { status: "up", connected: true, engine: "postgresql" },
      filters,
      pagination: {
        limit: filters.limit,
        offset: filters.offset,
        total: result.total
      },
      items: result.items
    });
  } catch (err) {
    next(err);
  }
});

export default router;
