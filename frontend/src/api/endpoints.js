import { getApiBaseUrl, getServerOrigin, requestJson } from "./client.js";

const isObject = (val) => Boolean(val) && typeof val === "object" && !Array.isArray(val);

export const api = {
  getHealth(options) {
    return requestJson(`${getServerOrigin()}/health`, {
      ...options,
      validate: (d) => isObject(d) && typeof d.status === "string"
    });
  },
  getReady(options) {
    return requestJson(`${getServerOrigin()}/ready`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.checks)
    });
  },
  getOverview(options) {
    return requestJson(`${getApiBaseUrl()}/overview`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.integrations)
    });
  },
  getServices(options) {
    return requestJson(`${getApiBaseUrl()}/services`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
    });
  },
  createService(payload, options) {
    return requestJson(`${getApiBaseUrl()}/services`, {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
      validate: (d) => isObject(d) && isObject(d.item)
    });
  },
  getPipelines(options) {
    return requestJson(`${getApiBaseUrl()}/pipelines`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
    });
  },
  createPipelineRun(payload, options) {
    return requestJson(`${getApiBaseUrl()}/pipelines`, {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
      validate: (d) => isObject(d) && isObject(d.item)
    });
  },
  getDeployments(options) {
    return requestJson(`${getApiBaseUrl()}/deployments`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
    });
  },
  createDeployment(payload, options) {
    return requestJson(`${getApiBaseUrl()}/deployments`, {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
      validate: (d) => isObject(d) && isObject(d.item)
    });
  },
  getDocker(options) {
    return requestJson(`${getApiBaseUrl()}/docker`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.containers)
    });
  },
  getKubernetes(options) {
    return requestJson(`${getApiBaseUrl()}/kubernetes`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.pods)
    });
  },
  getArgoCdStatus(options) {
    return requestJson(`${getApiBaseUrl()}/argocd/status`, {
      ...options,
      validate: (d) => isObject(d) && typeof d.connected === "boolean"
    });
  },
  getArgoCdApplications(options) {
    return requestJson(`${getApiBaseUrl()}/argocd/applications`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.applications)
    });
  },
  getArgoCdApplication(name, options) {
    return requestJson(`${getApiBaseUrl()}/argocd/applications/${encodeURIComponent(name)}`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.application)
    });
  },
  getMonitoring(options) {
    return requestJson(`${getApiBaseUrl()}/monitoring`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.process) && isObject(d.http)
    });
  },
  getMonitoringStatus(options) {
    return requestJson(`${getApiBaseUrl()}/monitoring/status`, {
      ...options,
      validate: (d) => isObject(d) && typeof d.connected === "boolean"
    });
  },
  getMonitoringTargets({ state = "active", ...options } = {}) {
    const params = new URLSearchParams({ state });
    return requestJson(`${getApiBaseUrl()}/monitoring/targets?${params.toString()}`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.targets)
    });
  },
  getMonitoringCluster(options) {
    return requestJson(`${getApiBaseUrl()}/monitoring/cluster`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.cluster) && isObject(d.pods)
    });
  },
  getMonitoringMetrics({ window = "1h", ...options } = {}) {
    const params = new URLSearchParams({ window });
    return requestJson(`${getApiBaseUrl()}/monitoring/metrics?${params.toString()}`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.backend) && Array.isArray(d.series)
    });
  },
  getMonitoringAlerts(options) {
    return requestJson(`${getApiBaseUrl()}/monitoring/alerts`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.alerts)
    });
  },
  getInfrastructure(options) {
    return requestJson(`${getApiBaseUrl()}/infrastructure`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.terraform) && isObject(d.aws)
    });
  },
  createInfraResource(payload, options) {
    return requestJson(`${getApiBaseUrl()}/infrastructure`, {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
      validate: (d) => isObject(d) && isObject(d.item)
    });
  },
  getActivity({ category, limit = 30, ...options } = {}) {
    const params = new URLSearchParams();
    if (category && category !== "all") params.set("category", category);
    if (limit) params.set("limit", String(limit));
    const qs = params.toString();
    return requestJson(`${getApiBaseUrl()}/activity${qs ? `?${qs}` : ""}`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
    });
  },
  getIntegrations(options) {
    return requestJson(`${getApiBaseUrl()}/integrations`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.integrations)
    });
  }
};
