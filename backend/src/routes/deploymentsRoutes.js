import { Router } from "express";
import { z } from "zod";
import { getDatabaseStatus } from "../db/status.js";
import { AppError } from "../middleware/errorHandler.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listDeploymentsQuerySchema = z.object({
  environment: z.enum(["development", "staging", "production"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25)
});

const createDeploymentSchema = z.object({
  serviceName: z.string().trim().min(2).max(64),
  environment: z.enum(["development", "staging", "production"]),
  imageTag: z.string().trim().min(1).max(128),
  commitSha: z.string().trim().min(7).max(40).optional()
});

router.get("/", validate(listDeploymentsQuerySchema, "query"), (req, res) => {
  res.status(200).json({
    timestamp: new Date().toISOString(),
    storage: getDatabaseStatus(),
    filters: req.validated.query,
    items: []
  });
});

router.post("/", validate(createDeploymentSchema, "body"), (_req, _res, next) => {
  next(
    new AppError(
      "Cannot record deployment: PostgreSQL storage is scheduled for Phase 3.",
      {
        statusCode: 503,
        code: "DATABASE_NOT_CONFIGURED",
        details: { phase: 3 }
      }
    )
  );
});

export default router;
