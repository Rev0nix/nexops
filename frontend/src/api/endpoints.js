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
  getPipelines(options) {
    return requestJson(`${getApiBaseUrl()}/pipelines`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
    });
  },
  getDeployments(options) {
    return requestJson(`${getApiBaseUrl()}/deployments`, {
      ...options,
      validate: (d) => isObject(d) && Array.isArray(d.items)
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
  getMonitoring(options) {
    return requestJson(`${getApiBaseUrl()}/monitoring`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.process) && isObject(d.http)
    });
  },
  getInfrastructure(options) {
    return requestJson(`${getApiBaseUrl()}/infrastructure`, {
      ...options,
      validate: (d) => isObject(d) && isObject(d.terraform) && isObject(d.aws)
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
