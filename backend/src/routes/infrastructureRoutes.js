import { Router } from "express";
import { z } from "zod";
import {
  createInfraResource,
  listInfraResources
} from "../db/repositories/infraResourcesRepository.js";
import { validate } from "../middleware/validate.js";
import { getInfrastructureStatus } from "../services/infrastructureService.js";

const router = Router();

const listInfraQuerySchema = z.object({
  provider: z
    .enum(["docker", "kubernetes", "terraform", "aws", "helm", "argocd"])
    .optional(),
  environment: z.enum(["development", "staging", "production"]).optional(),
  status: z
    .enum(["planned", "provisioning", "active", "degraded", "destroyed"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

const createInfraSchema = z.object({
  resourceName: z.string().trim().min(2).max(128),
  resourceType: z.string().trim().min(2).max(64),
  provider: z.enum(["docker", "kubernetes", "terraform", "aws", "helm", "argocd"]),
  environment: z.enum(["development", "staging", "production"]).default("development"),
  status: z
    .enum(["planned", "provisioning", "active", "degraded", "destroyed"])
    .default("planned"),
  region: z.string().trim().max(64).optional(),
  metadata: z.record(z.string(), z.unknown()).default({})
});

router.get("/", validate(listInfraQuerySchema, "query"), async (req, res, next) => {
  try {
    const filters = req.validated.query;
    const [infraStatus, resourcesResult] = await Promise.all([
      Promise.resolve(getInfrastructureStatus()),
      listInfraResources(filters)
    ]);

    res.status(200).json({
      timestamp: new Date().toISOString(),
      storage: { status: "up", connected: true, engine: "postgresql" },
      ...infraStatus,
      pagination: {
        limit: filters.limit,
        offset: filters.offset,
        total: resourcesResult.total
      },
      resources: resourcesResult.items
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate(createInfraSchema, "body"), async (req, res, next) => {
  try {
    const item = await createInfraResource(req.validated.body);
    res.status(201).json({
      timestamp: new Date().toISOString(),
      item
    });
  } catch (err) {
    next(err);
  }
});

export default router;
