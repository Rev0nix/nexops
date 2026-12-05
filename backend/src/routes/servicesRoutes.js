import { Router } from "express";
import { z } from "zod";
import { getDatabaseStatus } from "../db/status.js";
import { AppError } from "../middleware/errorHandler.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listServicesQuerySchema = z.object({
  environment: z.enum(["development", "staging", "production"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25)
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
  owner: z.string().trim().min(2).max(64).default("platform-team")
});

router.get("/", validate(listServicesQuerySchema, "query"), (req, res) => {
  res.status(200).json({
    timestamp: new Date().toISOString(),
    storage: getDatabaseStatus(),
    filters: req.validated.query,
    items: []
  });
});

router.post("/", validate(createServiceSchema, "body"), (_req, _res, next) => {
  next(
    new AppError(
      "Cannot persist service registration: PostgreSQL storage is scheduled for Phase 3.",
      {
        statusCode: 503,
        code: "DATABASE_NOT_CONFIGURED",
        details: { phase: 3 }
      }
    )
  );
});

export default router;
