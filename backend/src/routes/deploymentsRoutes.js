import { Router } from "express";
import { z } from "zod";
import {
  createDeployment,
  listDeployments
} from "../db/repositories/deploymentsRepository.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const listDeploymentsQuerySchema = z.object({
  environment: z.enum(["development", "staging", "production"]).optional(),
  status: z
    .enum(["pending", "in_progress", "succeeded", "failed", "rolled_back"])
    .optional(),
  serviceId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

const createDeploymentSchema = z
  .object({
    serviceId: z.string().uuid().optional(),
    serviceName: z.string().trim().min(2).max(64).optional(),
    environment: z.enum(["development", "staging", "production"]),
    imageTag: z.string().trim().min(1).max(128),
    commitSha: z.string().trim().min(7).max(40).optional(),
    status: z
      .enum(["pending", "in_progress", "succeeded", "failed", "rolled_back"])
      .default("succeeded"),
    triggeredBy: z.string().trim().min(2).max(64).default("api"),
    notes: z.string().trim().max(500).optional()
  })
  .refine((data) => Boolean(data.serviceId || data.serviceName), {
    message: "Either serviceId or serviceName must be provided",
    path: ["serviceId"]
  });

router.get(
  "/",
  validate(listDeploymentsQuerySchema, "query"),
  async (req, res, next) => {
    try {
      const filters = req.validated.query;
      const result = await listDeployments(filters);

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
  }
);

router.post(
  "/",
  validate(createDeploymentSchema, "body"),
  async (req, res, next) => {
    try {
      const item = await createDeployment(req.validated.body);
      res.status(201).json({
        timestamp: new Date().toISOString(),
        item
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
