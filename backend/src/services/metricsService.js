import os from "node:os";
import client from "prom-client";

const register = new client.Registry();

register.setDefaultLabels({
  app: "cloudops-backend"
});

client.collectDefaultMetrics({
  register,
  prefix: "cloudops_process_"
});

export const httpRequestsTotal = new client.Counter({
  name: "cloudops_http_requests_total",
  help: "Total number of HTTP requests handled by CloudOps API",
  labelNames: ["method", "route", "status_code"],
  registers: [register]
});

export const httpErrorsTotal = new client.Counter({
  name: "cloudops_http_errors_total",
  help: "Total number of HTTP 4xx and 5xx responses",
  labelNames: ["method", "route", "status_code"],
  registers: [register]
});

export const httpRequestDurationSeconds = new client.Histogram({
  name: "cloudops_http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register]
});

export const activeRequestsGauge = new client.Gauge({
  name: "cloudops_http_active_requests",
  help: "Number of in-flight HTTP requests",
  registers: [register]
});

export function getMetricsRegistry() {
  return register;
}

export async function getPrometheusText() {
  return register.metrics();
}

export async function getMonitoringSnapshot() {
  const metricsJson = await register.getMetricsAsJSON();
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();

  const findMetric = (name) => metricsJson.find((m) => m.name === name);
  const requestsMetric = findMetric("cloudops_http_requests_total");
  const errorsMetric = findMetric("cloudops_http_errors_total");
  const durationMetric = findMetric("cloudops_http_request_duration_seconds");

  const totalRequests =
    requestsMetric?.values?.reduce((sum, item) => sum + (item.value || 0), 0) || 0;
  const totalErrors =
    errorsMetric?.values?.reduce((sum, item) => sum + (item.value || 0), 0) || 0;

  let avgLatencyMs = null;
  if (durationMetric?.values?.length) {
    const sumEntry = durationMetric.values
      .filter((v) => v.metricName === "cloudops_http_request_duration_seconds_sum")
      .reduce((acc, v) => acc + v.value, 0);
    const countEntry = durationMetric.values
      .filter((v) => v.metricName === "cloudops_http_request_duration_seconds_count")
      .reduce((acc, v) => acc + v.value, 0);
    if (countEntry > 0) {
      avgLatencyMs = Number(((sumEntry / countEntry) * 1000).toFixed(2));
    }
  }

  const routeBreakdownMap = new Map();
  for (const entry of requestsMetric?.values || []) {
    const route = entry.labels?.route || "unknown";
    const statusCode = Number(entry.labels?.status_code || 0);
    const current = routeBreakdownMap.get(route) || {
      route,
      requests: 0,
      errors: 0
    };
    current.requests += entry.value || 0;
    if (statusCode >= 400) {
      current.errors += entry.value || 0;
    }
    routeBreakdownMap.set(route, current);
  }

  return {
    uptimeSeconds: Math.floor(process.uptime()),
    process: {
      pid: process.pid,
      nodeVersion: process.version,
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
      externalBytes: mem.external,
      cpuUserMicros: cpu.user,
      cpuSystemMicros: cpu.system
    },
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      cpuCount: os.cpus().length,
      loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
      totalMemoryBytes: os.totalmem(),
      freeMemoryBytes: os.freemem()
    },
    http: {
      totalRequests,
      totalErrors,
      errorRatePercent:
        totalRequests > 0
          ? Number(((totalErrors / totalRequests) * 100).toFixed(2))
          : 0,
      avgLatencyMs,
      routeBreakdown: Array.from(routeBreakdownMap.values())
    }
  };
}
