import { z } from "zod";
import { config } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { getMonitoringSnapshot } from "./metricsService.js";

const TARGET_STATE_SCHEMA = z.enum(["active", "dropped", "all"]).default("active");

const WINDOW_CONFIG = {
  "15m": { seconds: 15 * 60, step: "30s" },
  "30m": { seconds: 30 * 60, step: "60s" },
  "1h": { seconds: 60 * 60, step: "120s" },
  "3h": { seconds: 3 * 60 * 60, step: "300s" },
  "6h": { seconds: 6 * 60 * 60, step: "600s" }
};
const WINDOW_SCHEMA = z.enum(["15m", "30m", "1h", "3h", "6h"]).default("1h");

function createPrometheusFetcher({ baseUrl, timeoutMs = 4000 }) {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  return async function fetchPrometheusJson(requestPath) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${normalizedBase}${requestPath}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`Prometheus responded with HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (payload?.status === "error") {
        throw new Error(payload.error || "Prometheus API returned an error");
      }
      return payload;
    } finally {
      clearTimeout(timer);
    }
  };
}

function resolvePrometheusClient(arg = {}) {
  const options = typeof arg === "string" ? { prometheusUrl: arg } : arg || {};
  const rawUrl = (options.prometheusUrl ?? config.PROMETHEUS_URL ?? "").trim();
  const timeoutMs = options.timeoutMs ?? config.PROMETHEUS_TIMEOUT_MS ?? 4000;

  if (!rawUrl && !options.fetcher) {
    return {
      configured: false,
      url: null,
      reason:
        "PROMETHEUS_URL is not configured. Deploy kube-prometheus-stack or set PROMETHEUS_URL.",
      fetcher: null
    };
  }

  let parsed = null;
  if (rawUrl) {
    try {
      parsed = new URL(rawUrl);
    } catch {
      return {
        configured: false,
        url: null,
        reason: "PROMETHEUS_URL is not a valid URL.",
        fetcher: null
      };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        configured: false,
        url: null,
        reason: "PROMETHEUS_URL must use http:// or https://.",
        fetcher: null
      };
    }
  }

  if (!options.fetcher && config.NODE_ENV === "test" && !options.allowInTest) {
    return {
      configured: true,
      url: parsed?.origin || rawUrl,
      skipInTest: true,
      reason: "External Prometheus API polling is skipped in test mode.",
      fetcher: null
    };
  }

  return {
    configured: true,
    url: parsed ? parsed.origin : "mock://prometheus",
    reason: null,
    fetcher:
      options.fetcher ||
      createPrometheusFetcher({
        baseUrl: rawUrl,
        timeoutMs
      })
  };
}

async function runPromQuery(fetcher, expr) {
  const qs = new URLSearchParams({ query: expr }).toString();
  const res = await fetcher(`/api/v1/query?${qs}`);
  return res?.data?.result || [];
}

async function runPromRangeQuery(fetcher, expr, start, end, step) {
  const qs = new URLSearchParams({
    query: expr,
    start: String(start),
    end: String(end),
    step
  }).toString();
  const res = await fetcher(`/api/v1/query_range?${qs}`);
  return res?.data?.result || [];
}

function toFiniteNumber(raw, decimals = null) {
  if (raw === undefined || raw === null) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  if (typeof decimals === "number") {
    return Number(num.toFixed(decimals));
  }
  return num;
}

function firstVectorValue(results, decimals = null) {
  const val = results?.[0]?.value?.[1];
  return toFiniteNumber(val, decimals);
}

function normalizeTarget(item) {
  const labels = item?.labels || {};
  const lastScrapeSec = toFiniteNumber(item?.lastScrapeDuration);
  return {
    job: labels.job || item?.scrapePool || "unknown",
    instance: labels.instance || item?.scrapeUrl || "",
    namespace: labels.namespace || null,
    pod: labels.pod || null,
    service: labels.service || null,
    scrapePool: item?.scrapePool || "",
    health: item?.health || "unknown",
    lastScrape: item?.lastScrape || null,
    lastScrapeDurationMs:
      lastScrapeSec !== null ? Number((lastScrapeSec * 1000).toFixed(2)) : null,
    lastError: item?.lastError || null
  };
}

function normalizeAlert(alert) {
  const labels = alert?.labels || {};
  const annotations = alert?.annotations || {};
  const name = labels.alertname || "UnknownAlert";
  return {
    name,
    state: alert?.state || "unknown",
    severity: labels.severity || "none",
    namespace: labels.namespace || null,
    service: labels.service || null,
    summary: annotations.summary || annotations.message || null,
    description: annotations.description || null,
    activeAt: alert?.activeAt || null,
    isWatchdog: name === "Watchdog"
  };
}

function summarizeTargets(targets) {
  return targets.reduce(
    (acc, target) => {
      acc.total += 1;
      if (target.health === "up") acc.up += 1;
      else if (target.health === "down") acc.down += 1;
      else acc.unknown += 1;
      return acc;
    },
    { total: 0, up: 0, down: 0, unknown: 0 }
  );
}

function summarizeAlerts(alerts) {
  return alerts.reduce(
    (acc, alert) => {
      acc.total += 1;
      const isMetaAlert = alert.isWatchdog || alert.name === "InfoInhibitor";
      if (alert.state === "firing") {
        acc.firing += 1;
        if (!isMetaAlert) acc.actionableFiring += 1;
      } else if (alert.state === "pending") {
        acc.pending += 1;
      }
      return acc;
    },
    { total: 0, firing: 0, actionableFiring: 0, pending: 0 }
  );
}

export async function checkPrometheusStatus(prometheusUrlOrOptions = config.PROMETHEUS_URL) {
  const client = resolvePrometheusClient(prometheusUrlOrOptions);
  if (!client.configured || client.skipInTest) {
    return {
      status: client.skipInTest ? "unavailable" : "not_configured",
      connected: false,
      url: client.url,
      version: null,
      reason: client.reason
    };
  }

  try {
    const payload = await client.fetcher("/api/v1/status/buildinfo");
    return {
      status: "connected",
      connected: true,
      url: client.url,
      version: payload?.data?.version || null,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      url: client.url,
      version: null,
      reason: `Prometheus unreachable: ${err.message}`
    };
  }
}

export async function getMonitoringData(options = {}) {
  const [snapshot, prometheus] = await Promise.all([
    getMonitoringSnapshot(),
    checkPrometheusStatus(options)
  ]);

  return {
    status: "ok",
    metricsSource: "prom-client (live runtime & HTTP instrumentation)",
    prometheus,
    ...snapshot
  };
}

export async function getMonitoringStatus(options = {}) {
  const client = resolvePrometheusClient(options);
  if (!client.configured || client.skipInTest) {
    return {
      status: client.skipInTest ? "unavailable" : "not_configured",
      connected: false,
      url: client.url,
      version: null,
      targetsSummary: { total: 0, up: 0, down: 0, unknown: 0 },
      alertsSummary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
      reason: client.reason
    };
  }

  try {
    const [buildRes, targetsRes, alertsRes] = await Promise.all([
      client.fetcher("/api/v1/status/buildinfo"),
      client.fetcher("/api/v1/targets?state=active"),
      client.fetcher("/api/v1/alerts")
    ]);

    const targets = (targetsRes?.data?.activeTargets || []).map(normalizeTarget);
    const alerts = (alertsRes?.data?.alerts || []).map(normalizeAlert);

    return {
      status: "connected",
      connected: true,
      url: client.url,
      version: buildRes?.data?.version || null,
      revision: buildRes?.data?.revision || null,
      targetsSummary: summarizeTargets(targets),
      alertsSummary: summarizeAlerts(alerts),
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      url: client.url,
      version: null,
      targetsSummary: { total: 0, up: 0, down: 0, unknown: 0 },
      alertsSummary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
      reason: `Prometheus unreachable: ${err.message}`
    };
  }
}

export async function getMonitoringTargets(query = {}, options = {}) {
  const parsed = TARGET_STATE_SCHEMA.safeParse(query.state);
  if (!parsed.success) {
    throw new AppError("Invalid state filter; expected active, dropped, or all.", {
      statusCode: 400,
      code: "VALIDATION_ERROR"
    });
  }
  const state = parsed.data;

  const client = resolvePrometheusClient(options);
  if (!client.configured || client.skipInTest) {
    return {
      status: client.skipInTest ? "unavailable" : "not_configured",
      connected: false,
      state,
      summary: { total: 0, up: 0, down: 0, unknown: 0 },
      targets: [],
      reason: client.reason
    };
  }

  try {
    const res = await client.fetcher(`/api/v1/targets?state=${encodeURIComponent(state)}`);
    const rawTargets =
      state === "dropped"
        ? res?.data?.droppedTargets || []
        : state === "all"
          ? [...(res?.data?.activeTargets || []), ...(res?.data?.droppedTargets || [])]
          : res?.data?.activeTargets || [];

    const targets = rawTargets
      .map(normalizeTarget)
      .sort((a, b) => a.job.localeCompare(b.job) || a.instance.localeCompare(b.instance));

    return {
      status: "connected",
      connected: true,
      state,
      summary: summarizeTargets(targets),
      targets,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      state,
      summary: { total: 0, up: 0, down: 0, unknown: 0 },
      targets: [],
      reason: `Prometheus targets unavailable: ${err.message}`
    };
  }
}

export async function getMonitoringCluster(options = {}) {
  const client = resolvePrometheusClient(options);
  const emptyPayload = (status, reason) => ({
    status,
    connected: false,
    reason,
    cluster: {
      cpuUtilizationPercent: null,
      memoryUtilizationPercent: null,
      memoryUsedBytes: null,
      memoryTotalBytes: null
    },
    nodes: {
      total: 0,
      ready: 0,
      items: []
    },
    pods: {
      total: 0,
      ready: 0,
      running: 0,
      pending: 0,
      failed: 0,
      succeeded: 0,
      restartsTotal: 0
    },
    deployments: {
      total: 0,
      healthy: 0,
      unavailableReplicas: 0,
      items: []
    },
    alerts: {
      summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
      items: []
    }
  });

  if (!client.configured || client.skipInTest) {
    return emptyPayload(client.skipInTest ? "unavailable" : "not_configured", client.reason);
  }

  try {
    const [
      cpuPctRes,
      memPctRes,
      memUsedRes,
      memTotalRes,
      nodeReadyRes,
      nodeCpuRes,
      nodeMemRes,
      nodeLoadRes,
      podPhaseRes,
      podReadyRes,
      podRestartsRes,
      depDesiredRes,
      depAvailableRes,
      depUnavailableRes,
      alertsRes
    ] = await Promise.all([
      runPromQuery(client.fetcher, '100 - (avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)'),
      runPromQuery(client.fetcher, "(1 - (sum(node_memory_MemAvailable_bytes) / sum(node_memory_MemTotal_bytes))) * 100"),
      runPromQuery(client.fetcher, "sum(node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes)"),
      runPromQuery(client.fetcher, "sum(node_memory_MemTotal_bytes)"),
      runPromQuery(client.fetcher, 'kube_node_status_condition{condition="Ready",status="true"}'),
      runPromQuery(client.fetcher, '100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)'),
      runPromQuery(client.fetcher, "(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100"),
      runPromQuery(client.fetcher, "node_load1"),
      runPromQuery(client.fetcher, "sum by (phase) (kube_pod_status_phase == 1)"),
      runPromQuery(client.fetcher, 'count(kube_pod_status_ready{condition="true"} == 1)'),
      runPromQuery(client.fetcher, "sum(kube_pod_container_status_restarts_total)"),
      runPromQuery(client.fetcher, "kube_deployment_spec_replicas"),
      runPromQuery(client.fetcher, "kube_deployment_status_replicas_available"),
      runPromQuery(client.fetcher, "kube_deployment_status_replicas_unavailable"),
      client.fetcher("/api/v1/alerts")
    ]);

    const nodeStatsByInstance = new Map();
    for (const row of nodeCpuRes) {
      const inst = row.metric?.instance || "unknown";
      nodeStatsByInstance.set(inst, {
        instance: inst,
        cpuPercent: toFiniteNumber(row.value?.[1], 1),
        memoryPercent: null,
        load1m: null
      });
    }
    for (const row of nodeMemRes) {
      const inst = row.metric?.instance || "unknown";
      const cur = nodeStatsByInstance.get(inst) || {
        instance: inst,
        cpuPercent: null,
        memoryPercent: null,
        load1m: null
      };
      cur.memoryPercent = toFiniteNumber(row.value?.[1], 1);
      nodeStatsByInstance.set(inst, cur);
    }
    for (const row of nodeLoadRes) {
      const inst = row.metric?.instance || "unknown";
      const cur = nodeStatsByInstance.get(inst) || {
        instance: inst,
        cpuPercent: null,
        memoryPercent: null,
        load1m: null
      };
      cur.load1m = toFiniteNumber(row.value?.[1], 2);
      nodeStatsByInstance.set(inst, cur);
    }

    const readyByNodeName = new Map();
    for (const row of nodeReadyRes) {
      const node = row.metric?.node || "unknown";
      readyByNodeName.set(node, Number(row.value?.[1]) === 1);
    }

    const nodeItems = Array.from(nodeStatsByInstance.values()).map((entry, idx) => {
      const nodeName = Array.from(readyByNodeName.keys())[idx] || entry.instance;
      return {
        node: nodeName,
        ready: readyByNodeName.get(nodeName) ?? true,
        ...entry
      };
    });

    const phaseCounts = { Running: 0, Pending: 0, Failed: 0, Succeeded: 0 };
    for (const row of podPhaseRes) {
      const phase = row.metric?.phase;
      if (phase && phase in phaseCounts) {
        phaseCounts[phase] = toFiniteNumber(row.value?.[1], 0) || 0;
      }
    }
    const podsTotal =
      phaseCounts.Running + phaseCounts.Pending + phaseCounts.Failed + phaseCounts.Succeeded;

    const depMap = new Map();
    const ensureDep = (ns, name) => {
      const key = `${ns}/${name}`;
      if (!depMap.has(key)) {
        depMap.set(key, {
          namespace: ns,
          name,
          desired: 0,
          available: 0,
          unavailable: 0
        });
      }
      return depMap.get(key);
    };
    for (const row of depDesiredRes) {
      const dep = ensureDep(row.metric?.namespace || "default", row.metric?.deployment || "");
      dep.desired = toFiniteNumber(row.value?.[1], 0) || 0;
    }
    for (const row of depAvailableRes) {
      const dep = ensureDep(row.metric?.namespace || "default", row.metric?.deployment || "");
      dep.available = toFiniteNumber(row.value?.[1], 0) || 0;
    }
    for (const row of depUnavailableRes) {
      const dep = ensureDep(row.metric?.namespace || "default", row.metric?.deployment || "");
      dep.unavailable = toFiniteNumber(row.value?.[1], 0) || 0;
    }

    const deploymentsList = Array.from(depMap.values()).sort(
      (a, b) => a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name)
    );
    const healthyDeployments = deploymentsList.filter(
      (d) => d.unavailable === 0 && d.available >= d.desired
    ).length;
    const unavailableReplicas = deploymentsList.reduce((acc, d) => acc + d.unavailable, 0);

    const alerts = (alertsRes?.data?.alerts || [])
      .map(normalizeAlert)
      .sort((a, b) => Number(a.isWatchdog) - Number(b.isWatchdog) || a.name.localeCompare(b.name));

    return {
      status: "connected",
      connected: true,
      reason: null,
      cluster: {
        cpuUtilizationPercent: firstVectorValue(cpuPctRes, 2),
        memoryUtilizationPercent: firstVectorValue(memPctRes, 2),
        memoryUsedBytes: firstVectorValue(memUsedRes, 0),
        memoryTotalBytes: firstVectorValue(memTotalRes, 0)
      },
      nodes: {
        total: readyByNodeName.size || nodeItems.length,
        ready: Array.from(readyByNodeName.values()).filter(Boolean).length,
        items: nodeItems
      },
      pods: {
        total: podsTotal,
        ready: firstVectorValue(podReadyRes, 0) || 0,
        running: phaseCounts.Running,
        pending: phaseCounts.Pending,
        failed: phaseCounts.Failed,
        succeeded: phaseCounts.Succeeded,
        restartsTotal: firstVectorValue(podRestartsRes, 0) || 0
      },
      deployments: {
        total: deploymentsList.length,
        healthy: healthyDeployments,
        unavailableReplicas,
        items: deploymentsList
      },
      alerts: {
        summary: summarizeAlerts(alerts),
        items: alerts
      }
    };
  } catch (err) {
    return emptyPayload("unavailable", `Prometheus cluster query failed: ${err.message}`);
  }
}

export async function getMonitoringMetrics(query = {}, options = {}) {
  const parsedWindow = WINDOW_SCHEMA.safeParse(query.window);
  if (!parsedWindow.success) {
    throw new AppError("Invalid window parameter; expected 15m, 30m, 1h, 3h, or 6h.", {
      statusCode: 400,
      code: "VALIDATION_ERROR"
    });
  }
  const windowKey = parsedWindow.data;
  const { seconds, step } = WINDOW_CONFIG[windowKey];

  const client = resolvePrometheusClient(options);
  const emptyMetrics = (status, reason) => ({
    status,
    connected: false,
    window: windowKey,
    reason,
    backend: {
      requestRatePerSec: null,
      errorRatePercent: null,
      error5xxRatePerSec: null,
      latencyP50Ms: null,
      latencyP95Ms: null,
      latencyP99Ms: null,
      activeRequests: null,
      rssBytes: null,
      heapUsedBytes: null,
      eventLoopLagP99Ms: null,
      processCpuCores: null
    },
    routes: [],
    series: []
  });

  if (!client.configured || client.skipInTest) {
    return emptyMetrics(client.skipInTest ? "unavailable" : "not_configured", client.reason);
  }

  const endSec = Math.floor((options.nowMs ?? Date.now()) / 1000);
  const startSec = endSec - seconds;

  try {
    const [
      reqRateRes,
      errRatioRes,
      err5xxRes,
      p50Res,
      p95Res,
      p99Res,
      activeReqRes,
      rssRes,
      heapRes,
      lagRes,
      cpuRes,
      routesRes,
      reqSeriesRes,
      errSeriesRes,
      p95SeriesRes
    ] = await Promise.all([
      runPromQuery(client.fetcher, "sum(rate(cloudops_http_requests_total[5m])) or vector(0)"),
      runPromQuery(
        client.fetcher,
        "((sum(rate(cloudops_http_errors_total[5m])) or vector(0)) / clamp_min(sum(rate(cloudops_http_requests_total[5m])), 0.001)) * 100"
      ),
      runPromQuery(
        client.fetcher,
        'sum(rate(cloudops_http_requests_total{status_code=~"5.."}[5m])) or vector(0)'
      ),
      runPromQuery(
        client.fetcher,
        "histogram_quantile(0.50, sum by (le) (rate(cloudops_http_request_duration_seconds_bucket[5m]))) * 1000"
      ),
      runPromQuery(
        client.fetcher,
        "histogram_quantile(0.95, sum by (le) (rate(cloudops_http_request_duration_seconds_bucket[5m]))) * 1000"
      ),
      runPromQuery(
        client.fetcher,
        "histogram_quantile(0.99, sum by (le) (rate(cloudops_http_request_duration_seconds_bucket[5m]))) * 1000"
      ),
      runPromQuery(client.fetcher, "sum(cloudops_http_active_requests)"),
      runPromQuery(client.fetcher, "max(cloudops_process_process_resident_memory_bytes)"),
      runPromQuery(client.fetcher, "max(cloudops_process_nodejs_heap_size_used_bytes)"),
      runPromQuery(client.fetcher, "max(cloudops_process_nodejs_eventloop_lag_p99_seconds) * 1000"),
      runPromQuery(client.fetcher, "sum(rate(cloudops_process_process_cpu_seconds_total[5m]))"),
      runPromQuery(
        client.fetcher,
        "sum by (method, route, status_code) (rate(cloudops_http_requests_total[5m]))"
      ),
      runPromRangeQuery(
        client.fetcher,
        "sum(rate(cloudops_http_requests_total[5m]))",
        startSec,
        endSec,
        step
      ),
      runPromRangeQuery(
        client.fetcher,
        "(sum(rate(cloudops_http_errors_total[5m])) / clamp_min(sum(rate(cloudops_http_requests_total[5m])), 0.001)) * 100",
        startSec,
        endSec,
        step
      ),
      runPromRangeQuery(
        client.fetcher,
        "histogram_quantile(0.95, sum by (le) (rate(cloudops_http_request_duration_seconds_bucket[5m]))) * 1000",
        startSec,
        endSec,
        step
      )
    ]);

    const pointMap = new Map();
    const mergeSeries = (seriesResult, field, decimals) => {
      const values = seriesResult?.[0]?.values || [];
      for (const [ts, raw] of values) {
        const key = Number(ts);
        if (!pointMap.has(key)) {
          pointMap.set(key, {
            timestamp: new Date(key * 1000).toISOString(),
            ts: key,
            requestRatePerSec: null,
            errorRatePercent: null,
            latencyP95Ms: null
          });
        }
        pointMap.get(key)[field] = toFiniteNumber(raw, decimals);
      }
    };
    mergeSeries(reqSeriesRes, "requestRatePerSec", 4);
    mergeSeries(errSeriesRes, "errorRatePercent", 2);
    mergeSeries(p95SeriesRes, "latencyP95Ms", 2);

    const series = Array.from(pointMap.values()).sort((a, b) => a.ts - b.ts);

    const routes = routesRes
      .map((row) => ({
        method: row.metric?.method || "GET",
        route: row.metric?.route || "unknown",
        statusCode: row.metric?.status_code || "200",
        ratePerSec: toFiniteNumber(row.value?.[1], 4) || 0
      }))
      .sort((a, b) => b.ratePerSec - a.ratePerSec)
      .slice(0, 15);

    return {
      status: "connected",
      connected: true,
      window: windowKey,
      reason: null,
      backend: {
        requestRatePerSec: firstVectorValue(reqRateRes, 4),
        errorRatePercent: firstVectorValue(errRatioRes, 2),
        error5xxRatePerSec: firstVectorValue(err5xxRes, 4),
        latencyP50Ms: firstVectorValue(p50Res, 2),
        latencyP95Ms: firstVectorValue(p95Res, 2),
        latencyP99Ms: firstVectorValue(p99Res, 2),
        activeRequests: firstVectorValue(activeReqRes, 0),
        rssBytes: firstVectorValue(rssRes, 0),
        heapUsedBytes: firstVectorValue(heapRes, 0),
        eventLoopLagP99Ms: firstVectorValue(lagRes, 2),
        processCpuCores: firstVectorValue(cpuRes, 4)
      },
      routes,
      series
    };
  } catch (err) {
    return emptyMetrics("unavailable", `Prometheus metrics query failed: ${err.message}`);
  }
}

export async function getMonitoringAlerts(options = {}) {
  const client = resolvePrometheusClient(options);
  if (!client.configured || client.skipInTest) {
    return {
      status: client.skipInTest ? "unavailable" : "not_configured",
      connected: false,
      summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
      alerts: [],
      ruleGroups: [],
      reason: client.reason
    };
  }

  try {
    const [alertsRes, rulesRes] = await Promise.all([
      client.fetcher("/api/v1/alerts"),
      client.fetcher("/api/v1/rules?type=alert")
    ]);

    const alerts = (alertsRes?.data?.alerts || [])
      .map(normalizeAlert)
      .sort((a, b) => Number(a.isWatchdog) - Number(b.isWatchdog) || a.name.localeCompare(b.name));

    const ruleGroups = (rulesRes?.data?.groups || []).map((g) => ({
      name: g.name,
      file: g.file,
      interval: g.interval,
      rulesCount: (g.rules || []).length,
      rules: (g.rules || []).map((r) => ({
        name: r.name,
        state: r.state || "inactive",
        health: r.health || "ok",
        severity: r.labels?.severity || "none",
        duration: r.duration || 0
      }))
    }));

    return {
      status: "connected",
      connected: true,
      summary: summarizeAlerts(alerts),
      alerts,
      ruleGroups,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
      alerts: [],
      ruleGroups: [],
      reason: `Prometheus alerts unavailable: ${err.message}`
    };
  }
}
