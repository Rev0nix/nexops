import http from "node:http";
import https from "node:https";
import { config } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";

const VALID_APP_NAME_RE = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

function createArgoFetcher({ baseUrl, token, insecureTls = false, timeoutMs = 4000 }) {
  const target = new URL(baseUrl);
  const isHttps = target.protocol === "https:";
  const transport = isHttps ? https : http;
  const agent = isHttps
    ? new https.Agent({
        rejectUnauthorized: !insecureTls,
        keepAlive: false
      })
    : undefined;
  const basePath = target.pathname.replace(/\/+$/, "");

  return function fetchArgoJson(requestPath) {
    return new Promise((resolve, reject) => {
      const req = transport.request(
        {
          hostname: target.hostname,
          port: target.port || (isHttps ? 443 : 80),
          path: `${basePath}${requestPath}`,
          method: "GET",
          agent,
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            body += chunk;
          });
          res.on("end", () => {
            if (res.statusCode === 401 || res.statusCode === 403) {
              return reject(
                new AppError("Argo CD API authentication or RBAC check failed", {
                  statusCode: res.statusCode,
                  code: "ARGOCD_AUTH_ERROR"
                })
              );
            }
            if (res.statusCode === 404) {
              return reject(
                new AppError("Argo CD resource not found", {
                  statusCode: 404,
                  code: "ARGOCD_NOT_FOUND"
                })
              );
            }
            if (res.statusCode >= 400) {
              return reject(
                new Error(`Argo CD API returned HTTP ${res.statusCode}`)
              );
            }
            try {
              resolve(JSON.parse(body));
            } catch (err) {
              reject(new Error(`Invalid JSON from Argo CD API: ${err.message}`));
            }
          });
        }
      );

      req.setTimeout(timeoutMs, () => {
        req.destroy(new Error(`Argo CD API request timed out after ${timeoutMs}ms`));
      });
      req.on("error", reject);
      req.end();
    });
  };
}

function resolveArgoClient(options = {}) {
  const serverUrl = (options.serverUrl ?? config.ARGOCD_SERVER_URL ?? "").trim();
  const token = (options.token ?? config.ARGOCD_TOKEN ?? "").trim();
  const insecureTls = options.insecureTls ?? config.ARGOCD_INSECURE_TLS;
  const timeoutMs = options.timeoutMs ?? config.ARGOCD_TIMEOUT_MS ?? 4000;

  if (!serverUrl && !options.fetcher) {
    return {
      configured: false,
      serverUrl: null,
      reason: "ARGOCD_SERVER_URL is not configured.",
      fetcher: null
    };
  }

  let parsedUrl;
  try {
    parsedUrl = serverUrl ? new URL(serverUrl) : null;
  } catch {
    return {
      configured: false,
      serverUrl: null,
      reason: "ARGOCD_SERVER_URL is not a valid URL.",
      fetcher: null
    };
  }

  if (parsedUrl && parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return {
      configured: false,
      serverUrl: null,
      reason: "ARGOCD_SERVER_URL must use http:// or https://.",
      fetcher: null
    };
  }

  if (!options.fetcher && config.NODE_ENV === "test" && !options.allowInTest) {
    return {
      configured: true,
      serverUrl: parsedUrl?.origin || serverUrl,
      skipInTest: true,
      reason: "External Argo CD API polling is skipped in test mode.",
      fetcher: null
    };
  }

  const normalizedOrigin = parsedUrl ? parsedUrl.origin : "mock://argocd";
  const fetcher =
    options.fetcher ||
    createArgoFetcher({
      baseUrl: serverUrl,
      token,
      insecureTls,
      timeoutMs
    });

  return {
    configured: true,
    serverUrl: normalizedOrigin,
    reason: null,
    fetcher
  };
}

function normalizeSyncStatus(raw) {
  if (raw === "Synced" || raw === "OutOfSync") return raw;
  return raw || "Unknown";
}

function normalizeHealthStatus(raw) {
  return raw || "Unknown";
}

function resolveLastSyncedAt(app) {
  const history = app?.status?.history || [];
  const latestHistory = history.length > 0 ? history[history.length - 1] : null;
  return (
    app?.status?.operationState?.finishedAt ||
    latestHistory?.deployedAt ||
    app?.status?.reconciledAt ||
    null
  );
}

export function mapArgoApplicationSummary(app) {
  const source = app?.spec?.source || (app?.spec?.sources || [])[0] || {};
  const destination = app?.spec?.destination || {};
  const sync = app?.status?.sync || {};
  const health = app?.status?.health || {};
  const operationState = app?.status?.operationState || {};
  const history = app?.status?.history || [];
  const resources = app?.status?.resources || [];

  return {
    name: app?.metadata?.name || "",
    namespace: app?.metadata?.namespace || "argocd",
    project: app?.spec?.project || "default",
    syncStatus: normalizeSyncStatus(sync.status),
    healthStatus: normalizeHealthStatus(health.status),
    healthMessage: health.message || null,
    repoURL: source.repoURL || null,
    targetRevision: source.targetRevision || "HEAD",
    path: source.path || source.chart || null,
    revision: sync.revision || null,
    destination: {
      server: destination.server || destination.name || null,
      namespace: destination.namespace || null
    },
    automatedSync: Boolean(app?.spec?.syncPolicy?.automated),
    pruneEnabled: Boolean(app?.spec?.syncPolicy?.automated?.prune),
    selfHealEnabled: Boolean(app?.spec?.syncPolicy?.automated?.selfHeal),
    lastSyncedAt: resolveLastSyncedAt(app),
    operationPhase: operationState.phase || null,
    operationFinishedAt: operationState.finishedAt || null,
    resourcesCount: resources.length,
    historyCount: history.length
  };
}

export function mapArgoApplicationDetail(app) {
  const summary = mapArgoApplicationSummary(app);
  const resources = (app?.status?.resources || []).map((res) => ({
    group: res.group || "",
    version: res.version || "v1",
    kind: res.kind || "",
    namespace: res.namespace || summary.destination.namespace || "",
    name: res.name || "",
    status: res.status || "Unknown",
    healthStatus: res.health?.status || "Healthy",
    healthMessage: res.health?.message || null,
    requiresPruning: Boolean(res.requiresPruning)
  }));

  const conditions = (app?.status?.conditions || []).map((c) => ({
    type: c.type || "",
    message: c.message || "",
    lastTransitionTime: c.lastTransitionTime || null
  }));

  const history = [...(app?.status?.history || [])]
    .reverse()
    .slice(0, 10)
    .map((item) => ({
      id: item.id,
      revision: item.revision || null,
      deployedAt: item.deployedAt || null,
      deployStartedAt: item.deployStartedAt || null
    }));

  return {
    ...summary,
    operationMessage: app?.status?.operationState?.message || null,
    reconciledAt: app?.status?.reconciledAt || null,
    resources,
    conditions,
    history
  };
}

function summarizeApplications(apps) {
  return apps.reduce(
    (acc, app) => {
      acc.total += 1;
      if (app.syncStatus === "Synced") acc.synced += 1;
      else if (app.syncStatus === "OutOfSync") acc.outOfSync += 1;
      if (app.healthStatus === "Healthy") acc.healthy += 1;
      else if (app.healthStatus === "Degraded" || app.healthStatus === "Missing") {
        acc.degraded += 1;
      }
      return acc;
    },
    { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 }
  );
}

export async function getArgoCdStatus(options = {}) {
  const client = resolveArgoClient(options);
  if (!client.configured) {
    return {
      status: "not_configured",
      connected: false,
      serverUrl: null,
      version: null,
      applicationCount: 0,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      reason: client.reason
    };
  }
  if (client.skipInTest) {
    return {
      status: "unavailable",
      connected: false,
      serverUrl: client.serverUrl,
      version: null,
      applicationCount: 0,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      reason: client.reason
    };
  }

  try {
    const [versionResp, appsResp] = await Promise.all([
      client.fetcher("/api/version"),
      client.fetcher("/api/v1/applications")
    ]);
    const apps = (appsResp?.items || []).map(mapArgoApplicationSummary);
    const summary = summarizeApplications(apps);
    return {
      status: "connected",
      connected: true,
      serverUrl: client.serverUrl,
      version: versionResp?.Version || null,
      applicationCount: summary.total,
      summary,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      serverUrl: client.serverUrl,
      version: null,
      applicationCount: 0,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      reason: err.message
    };
  }
}

export async function listArgoCdApplications(options = {}) {
  const client = resolveArgoClient(options);
  if (!client.configured) {
    return {
      status: "not_configured",
      connected: false,
      serverUrl: null,
      version: null,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      applications: [],
      reason: client.reason
    };
  }
  if (client.skipInTest) {
    return {
      status: "unavailable",
      connected: false,
      serverUrl: client.serverUrl,
      version: null,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      applications: [],
      reason: client.reason
    };
  }

  try {
    const [versionResp, appsResp] = await Promise.all([
      client.fetcher("/api/version").catch(() => ({})),
      client.fetcher("/api/v1/applications")
    ]);
    const applications = (appsResp?.items || []).map(mapArgoApplicationSummary);
    return {
      status: "connected",
      connected: true,
      serverUrl: client.serverUrl,
      version: versionResp?.Version || null,
      summary: summarizeApplications(applications),
      applications,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      serverUrl: client.serverUrl,
      version: null,
      summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
      applications: [],
      reason: err.message
    };
  }
}

export async function getArgoCdApplication(name, options = {}) {
  const normalizedName = String(name || "").trim();
  if (!VALID_APP_NAME_RE.test(normalizedName) || normalizedName.length > 128) {
    throw new AppError("Invalid Argo CD application name", {
      statusCode: 400,
      code: "INVALID_ARGOCD_APP_NAME"
    });
  }

  const client = resolveArgoClient(options);
  if (!client.configured) {
    throw new AppError(client.reason, {
      statusCode: 503,
      code: "ARGOCD_NOT_CONFIGURED"
    });
  }
  if (client.skipInTest) {
    throw new AppError(client.reason, {
      statusCode: 503,
      code: "ARGOCD_UNAVAILABLE"
    });
  }

  try {
    const app = await client.fetcher(
      `/api/v1/applications/${encodeURIComponent(normalizedName)}`
    );
    return {
      status: "connected",
      connected: true,
      serverUrl: client.serverUrl,
      application: mapArgoApplicationDetail(app)
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(`Failed to fetch Argo CD application '${normalizedName}': ${err.message}`, {
      statusCode: 502,
      code: "ARGOCD_UPSTREAM_ERROR"
    });
  }
}
