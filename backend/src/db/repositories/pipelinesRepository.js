import { query, withTransaction } from "../pool.js";
import { recordActivityEvent } from "./activityRepository.js";

export async function listPipelineRuns({
  status,
  branch,
  limit = 20,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`p.status = $${params.length}`);
  }
  if (branch) {
    params.push(branch);
    conditions.push(`p.branch = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM pipeline_runs p ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const runsRes = await query(
    `SELECT p.id,
            p.service_id AS "serviceId",
            s.name AS "serviceName",
            p.pipeline_name AS "pipelineName",
            p.branch,
            p.commit_sha AS "commitSha",
            p.trigger_type AS "triggerType",
            p.status,
            p.started_at AS "startedAt",
            p.finished_at AS "finishedAt",
            p.created_at AS "createdAt",
            p.updated_at AS "updatedAt"
     FROM pipeline_runs p
     LEFT JOIN services s ON s.id = p.service_id
     ${whereClause}
     ORDER BY p.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const runs = runsRes.rows;
  if (runs.length === 0) {
    return { items: [], total: countRes.rows[0]?.total || 0 };
  }

  const runIds = runs.map((r) => r.id);
  const stagesRes = await query(
    `SELECT id,
            pipeline_run_id AS "pipelineRunId",
            stage_name AS "stageName",
            stage_order AS "stageOrder",
            status,
            duration_ms AS "durationMs",
            details
     FROM pipeline_stages
     WHERE pipeline_run_id = ANY($1::uuid[])
     ORDER BY stage_order ASC`,
    [runIds]
  );

  const stagesByRun = new Map();
  for (const stage of stagesRes.rows) {
    const list = stagesByRun.get(stage.pipelineRunId) || [];
    list.push(stage);
    stagesByRun.set(stage.pipelineRunId, list);
  }

  return {
    items: runs.map((run) => ({
      ...run,
      stages: stagesByRun.get(run.id) || []
    })),
    total: countRes.rows[0]?.total || 0
  };
}

export async function createPipelineRun({
  serviceId = null,
  pipelineName,
  branch = "main",
  commitSha,
  triggerType = "manual",
  status = "queued",
  stages = []
}) {
  return withTransaction(async (client) => {
    const startedAt = status !== "queued" ? new Date().toISOString() : null;
    const finishedAt =
      status === "succeeded" || status === "failed" || status === "cancelled"
        ? new Date().toISOString()
        : null;

    const runRes = await query(
      `INSERT INTO pipeline_runs (service_id, pipeline_name, branch, commit_sha, trigger_type, status, started_at, finished_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id,
                 service_id AS "serviceId",
                 pipeline_name AS "pipelineName",
                 branch,
                 commit_sha AS "commitSha",
                 trigger_type AS "triggerType",
                 status,
                 started_at AS "startedAt",
                 finished_at AS "finishedAt",
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [
        serviceId,
        pipelineName,
        branch,
        commitSha,
        triggerType,
        status,
        startedAt,
        finishedAt
      ],
      client
    );

    const run = runRes.rows[0];
    const insertedStages = [];

    for (let idx = 0; idx < stages.length; idx += 1) {
      const stage = stages[idx];
      const stageRes = await query(
        `INSERT INTO pipeline_stages (pipeline_run_id, stage_name, stage_order, status, duration_ms, details)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id,
                   pipeline_run_id AS "pipelineRunId",
                   stage_name AS "stageName",
                   stage_order AS "stageOrder",
                   status,
                   duration_ms AS "durationMs",
                   details`,
        [
          run.id,
          stage.stageName,
          stage.stageOrder ?? idx + 1,
          stage.status ?? "pending",
          stage.durationMs ?? null,
          stage.details ?? null
        ],
        client
      );
      insertedStages.push(stageRes.rows[0]);
    }

    await recordActivityEvent(
      {
        category: "pipeline",
        severity: status === "failed" ? "error" : "info",
        title: `Pipeline ${status}: ${pipelineName}`,
        message: `Pipeline "${pipelineName}" on branch ${branch} (${commitSha.slice(0, 7)}) recorded with status "${status}".`,
        actor: triggerType,
        serviceId,
        metadata: {
          pipelineRunId: run.id,
          branch,
          status
        }
      },
      client
    );

    return {
      ...run,
      stages: insertedStages
    };
  });
}
