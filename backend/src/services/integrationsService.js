import { getDatabaseStatus } from "../db/status.js";
import { getArgoCdStatus } from "./argocdService.js";
import { getDockerOverview } from "./dockerService.js";
import { fetchGitHubPipelineRuns } from "./githubService.js";
import { getInfrastructureStatus } from "./infrastructureService.js";
import { getKubernetesOverview } from "./kubernetesService.js";
import { checkPrometheusStatus } from "./monitoringService.js";

export async function getAllIntegrationsStatus() {
  const [database, docker, kubernetes, prometheus, github, argocd, infrastructure] =
    await Promise.all([
      getDatabaseStatus(),
      getDockerOverview(),
      getKubernetesOverview(),
      checkPrometheusStatus(),
      fetchGitHubPipelineRuns(),
      getArgoCdStatus(),
      getInfrastructureStatus()
    ]);

  return {
    timestamp: new Date().toISOString(),
    integrations: {
      database: {
        name: "PostgreSQL",
        status: database.status,
        connected: database.connected,
        phase: 3,
        databaseName: database.databaseName || null,
        migrations: database.migrations || null,
        message: database.message
      },
      docker: {
        name: "Docker Engine",
        status: docker.status,
        connected: docker.connected,
        phase: 4,
        message:
          docker.reason ||
          `Connected to Docker ${docker.engine?.serverVersion || ""}`.trim()
      },
      kubernetes: {
        name: "Kubernetes",
        status: kubernetes.status,
        connected: kubernetes.connected,
        phase: 6,
        message: kubernetes.reason
      },
      prometheus: {
        name: "Prometheus",
        status: prometheus.status,
        connected: prometheus.connected,
        phase: 8,
        message: prometheus.reason || "Connected to Prometheus server"
      },
      githubActions: {
        name: "GitHub Actions",
        status: github.status,
        connected: github.connected,
        phase: 5,
        repo: github.repo,
        message:
          github.reason || `Connected to GitHub Actions for ${github.repo}`
      },
      terraform: {
        name: "Terraform",
        status: infrastructure.terraform.status,
        connected: infrastructure.terraform.configFilesCount > 0,
        phase: 9,
        message: infrastructure.terraform.message
      },
      aws: {
        name: "AWS",
        status: infrastructure.aws.status,
        connected: infrastructure.aws.connected,
        phase: 9,
        message: infrastructure.aws.message
      },
      argocd: {
        name: "Argo CD",
        status: argocd.status,
        connected: argocd.connected,
        version: argocd.version,
        applicationCount: argocd.applicationCount,
        phase: 10,
        message:
          argocd.reason ||
          `Connected to Argo CD ${argocd.version || ""} (${argocd.applicationCount} applications)`.trim()
      }
    }
  };
}
