import { Router } from "express";
import { z } from "zod";
import {
  createPipelineRun,
  listPipelineRuns
} from "../db/repositories/pipelinesRepository.js";
import { validate } from "../middleware/validate.js";
import { fetchGitHubPipelineRuns } from "../services/githubService.js";

const router = Router();

const listPipelinesQuerySchema = z.object({
  status: z
    .enum(["queued", "in_progress", "succeeded", "failed", "cancelled"])
    .optional(),
  branch: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

const stageSchema = z.object({
  stageName: z.string().trim().min(1).max(64),
  stageOrder: z.number().int().min(1).optional(),
  status: z
    .enum(["pending", "running", "succeeded", "failed", "skipped"])
    .default("succeeded"),
  durationMs: z.number().int().min(0).optional(),
  details: z.string().trim().max(500).optional()
});

const recordPipelineSchema = z.object({
  serviceId: z.string().uuid().optional(),
  pipelineName: z.string().trim().min(2).max(80),
  branch: z.string().trim().min(1).max(80).default("main"),
  commitSha: z.string().trim().min(7).max(40),
  triggerType: z
    .enum(["push", "pull_request", "manual", "schedule"])
    .default("manual"),
  status: z
    .enum(["queued", "in_progress", "succeeded", "failed", "cancelled"])
    .default("succeeded"),
  stages: z.array(stageSchema).max(20).default([])
});

router.get(
  "/",
  validate(listPipelinesQuerySchema, "query"),
  async (req, res, next) => {
    try {
      const filters = req.validated.query;
      const [dbRuns, github] = await Promise.all([
        listPipelineRuns(filters),
        fetchGitHubPipelineRuns()
      ]);

      res.status(200).json({
        timestamp: new Date().toISOString(),
        storage: { status: "up", connected: true, engine: "postgresql" },
        githubActions: {
          status: github.status,
          connected: github.connected,
          repo: github.repo,
          reason: github.reason,
          runs: github.runs
        },
        filters,
        pagination: {
          limit: filters.limit,
          offset: filters.offset,
          total: dbRuns.total
        },
        items: dbRuns.items
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/",
  validate(recordPipelineSchema, "body"),
  async (req, res, next) => {
    try {
      const item = await createPipelineRun(req.validated.body);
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
