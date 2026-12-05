import { Router } from "express";
import { z } from "zod";
import { getDatabaseStatus } from "../db/status.js";
import { AppError } from "../middleware/errorHandler.js";
import { validate } from "../middleware/validate.js";
import { fetchGitHubPipelineRuns } from "../services/githubService.js";

const router = Router();

const listPipelinesQuerySchema = z.object({
  status: z.enum(["queued", "in_progress", "completed", "failed"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

const recordPipelineSchema = z.object({
  pipelineName: z.string().trim().min(2).max(80),
  branch: z.string().trim().min(1).max(80).default("main"),
  commitSha: z.string().trim().min(7).max(40)
});

router.get("/", validate(listPipelinesQuerySchema, "query"), async (req, res, next) => {
  try {
    const github = await fetchGitHubPipelineRuns();

    res.status(200).json({
      timestamp: new Date().toISOString(),
      storage: getDatabaseStatus(),
      githubActions: {
        status: github.status,
        connected: github.connected,
        repo: github.repo,
        reason: github.reason
      },
      filters: req.validated.query,
      items: github.runs
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate(recordPipelineSchema, "body"), (_req, _res, next) => {
  next(
    new AppError(
      "Cannot persist pipeline run: PostgreSQL storage is scheduled for Phase 3.",
      {
        statusCode: 503,
        code: "DATABASE_NOT_CONFIGURED",
        details: { phase: 3 }
      }
    )
  );
});

export default router;
