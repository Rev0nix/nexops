import { query } from "../pool.js";
import { listActivityEvents } from "./activityRepository.js";
import { listDeployments } from "./deploymentsRepository.js";
import { listPipelineRuns } from "./pipelinesRepository.js";

export async function getOverviewSummary() {
  const [countsRes, deploymentsData, pipelinesData, activityData] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*)::int FROM services) AS services,
        (SELECT COUNT(*)::int FROM deployments) AS deployments,
        (SELECT COUNT(*)::int FROM pipeline_runs) AS "pipelineRuns",
        (SELECT COUNT(*)::int FROM infra_resources) AS "infraResources"
    `),
    listDeployments({ limit: 5, offset: 0 }),
    listPipelineRuns({ limit: 5, offset: 0 }),
    listActivityEvents({ limit: 8, offset: 0 })
  ]);

  return {
    counts: countsRes.rows[0] || {
      services: 0,
      deployments: 0,
      pipelineRuns: 0,
      infraResources: 0
    },
    recentDeployments: deploymentsData.items,
    recentPipelines: pipelinesData.items,
    recentActivity: activityData.items
  };
}
