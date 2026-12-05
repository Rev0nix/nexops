import { Router } from "express";
import { getOverviewSummary } from "../db/repositories/overviewRepository.js";
import { getDockerOverview } from "../services/dockerService.js";
import { getAllIntegrationsStatus } from "../services/integrationsService.js";
import { getKubernetesOverview } from "../services/kubernetesService.js";
import { getMonitoringSnapshot } from "../services/metricsService.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const [overview, integrationsData, monitoring, docker, kubernetes] =
      await Promise.all([
        getOverviewSummary(),
        getAllIntegrationsStatus(),
        getMonitoringSnapshot(),
        getDockerOverview(),
        getKubernetesOverview()
      ]);

    const dbIntegration = integrationsData.integrations.database;

    res.status(200).json({
      timestamp: new Date().toISOString(),
      storage: {
        status: dbIntegration.status,
        configured: dbIntegration.connected,
        connected: dbIntegration.connected,
        databaseName: dbIntegration.databaseName,
        migrations: dbIntegration.migrations
      },
      counts: {
        services: overview.counts.services,
        deployments: overview.counts.deployments,
        pipelineRuns: overview.counts.pipelineRuns,
        infraResources: overview.counts.infraResources,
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
      recentDeployments: overview.recentDeployments,
      recentPipelines: overview.recentPipelines,
      recentActivity: overview.recentActivity,
      integrations: integrationsData.integrations
    });
  } catch (err) {
    next(err);
  }
});

export default router;
