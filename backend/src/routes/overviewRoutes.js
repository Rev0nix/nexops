import { Router } from "express";
import { getDatabaseStatus } from "../db/status.js";
import { getAllIntegrationsStatus } from "../services/integrationsService.js";
import { getMonitoringSnapshot } from "../services/metricsService.js";
import { getDockerOverview } from "../services/dockerService.js";
import { getKubernetesOverview } from "../services/kubernetesService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const [integrationsData, monitoring, docker, kubernetes] = await Promise.all([
      getAllIntegrationsStatus(),
      getMonitoringSnapshot(),
      getDockerOverview(),
      getKubernetesOverview()
    ]);

    const database = getDatabaseStatus();

    res.status(200).json({
      timestamp: new Date().toISOString(),
      storage: database,
      counts: {
        services: null,
        deployments: null,
        pipelineRuns: null,
        infraResources: null,
        dockerContainersRunning: docker.connected
          ? docker.summary.runningContainers
          : null,
        kubernetesPods: kubernetes.connected ? kubernetes.summary.pods : null
      },
      runtime: {
        uptimeSeconds: monitoring.uptimeSeconds,
        httpRequestsTotal: monitoring.http.totalRequests,
        httpErrorRatePercent: monitoring.http.errorRatePercent
      },
      recentDeployments: [],
      recentPipelines: [],
      recentActivity: [],
      integrations: integrationsData.integrations
    });
  } catch (err) {
    next(err);
  }
});

export default router;
