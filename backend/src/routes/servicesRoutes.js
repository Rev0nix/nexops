import { Router } from "express";
import { z } from "zod";
import {
  createService,
  listServices
} from "../db/repositories/servicesRepository.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listServicesQuerySchema = z.object({
  environment: z.enum(["development", "staging", "production"]).optional(),
  status: z.enum(["active", "degraded", "inactive"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

const createServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, "Name must contain lowercase letters, numbers, or hyphens"),
  environment: z.enum(["development", "staging", "production"]).default("development"),
  repositoryUrl: z.string().url().optional(),
  owner: z.string().trim().min(2).max(64).default("platform-team"),
  status: z.enum(["active", "degraded", "inactive"]).default("active"),
  description: z.string().trim().max(500).optional()
});

router.get("/", validate(listServicesQuerySchema, "query"), async (req, res, next) => {
  try {
    const filters = req.validated.query;
    const result = await listServices(filters);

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

router.post("/", validate(createServiceSchema, "body"), async (req, res, next) => {
  try {
    const item = await createService(req.validated.body);
    res.status(201).json({
      timestamp: new Date().toISOString(),
      item
    });
  } catch (err) {
    next(err);
  }
});

export default router;
