import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp, createMetricsApp } from "../src/app.js";
import {
  getMonitoringAlerts,
  getMonitoringCluster,
  getMonitoringMetrics,
  getMonitoringStatus,
  getMonitoringTargets
} from "../src/services/monitoringService.js";

function createMockPromFetcher() {
  return async (reqPath) => {
    if (reqPath === "/api/v1/status/buildinfo") {
      return { status: "success", data: { version: "3.16.0", revision: "abc123" } };
    }
    if (reqPath.startsWith("/api/v1/targets")) {
      return {
        status: "success",
        data: {
          activeTargets: [
            {
              labels: {
                job: "nexops-backend-metrics",
                instance: "10.244.0.15:9091",
                namespace: "nexops",
                pod: "nexops-backend-123"
              },
              scrapePool: "serviceMonitor/monitoring/nexops-backend/0",
              health: "up",
              lastScrape: "2026-12-06T12:00:00Z",
              lastScrapeDuration: 0.0085,
              lastError: ""
            },
            {
              labels: {
                job: "node-exporter",
                instance: "172.22.0.2:9100",
                namespace: "monitoring"
              },
              scrapePool: "serviceMonitor/monitoring/kube-prometheus-stack-node-exporter/0",
              health: "up",
              lastScrape: "2026-12-06T12:00:01Z",
              lastScrapeDuration: 0.012,
              lastError: ""
            }
          ],
          droppedTargets: []
        }
      };
    }
    if (reqPath === "/api/v1/alerts") {
      return {
        status: "success",
        data: {
          alerts: [
            {
              labels: { alertname: "Watchdog", severity: "none", namespace: "monitoring" },
              annotations: { summary: "Always firing watchdog" },
              state: "firing",
              activeAt: "2026-12-06T10:00:00Z"
            }
          ]
        }
      };
    }
    if (reqPath === "/api/v1/rules?type=alert") {
      return {
        status: "success",
        data: {
          groups: [
            {
              name: "nexops.backend.api",
              file: "/etc/prometheus/rules/nexops.yaml",
              interval: 15,
              rules: [
                {
                  name: "NexOpsBackendUnavailable",
                  state: "inactive",
                  health: "ok",
                  duration: 60,
                  labels: { severity: "critical" }
                }
              ]
            }
          ]
        }
      };
    }
    if (reqPath.startsWith("/api/v1/query_range?")) {
      const url = new URL(`http://prom${reqPath}`);
      const query = url.searchParams.get("query") || "";
      const val = query.includes("histogram_quantile")
        ? "14.25"
        : query.includes("cloudops_http_errors_total")
          ? "0.5"
          : "2.4";
      return {
        status: "success",
        data: {
          resultType: "matrix",
          result: [
            {
              metric: {},
              values: [
                [1765020000, val],
                [1765020120, val]
              ]
            }
          ]
        }
      };
    }
    if (reqPath.startsWith("/api/v1/query?")) {
      const url = new URL(`http://prom${reqPath}`);
      const query = url.searchParams.get("query") || "";

      if (query.includes("node_cpu_seconds_total")) {
        return {
          status: "success",
          data: {
            result: [{ metric: { instance: "172.22.0.2:9100" }, value: [1765020000, "18.5"] }]
          }
        };
      }
      if (query.includes("node_memory_MemAvailable_bytes) / sum(node_memory_MemTotal_bytes)")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "46.2"] }] } };
      }
      if (query.includes("node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes")) {
        return {
          status: "success",
          data: {
            result: [{ metric: { instance: "172.22.0.2:9100" }, value: [1765020000, "46.2"] }]
          }
        };
      }
      if (query.includes("node_memory_MemTotal_bytes - node_memory_MemAvailable_bytes")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "7000000000"] }] } };
      }
      if (query.includes("sum(node_memory_MemTotal_bytes)")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "15000000000"] }] } };
      }
      if (query.includes("kube_node_status_condition")) {
        return {
          status: "success",
          data: {
            result: [{ metric: { node: "nexops-local-control-plane" }, value: [1765020000, "1"] }]
          }
        };
      }
      if (query === "node_load1") {
        return {
          status: "success",
          data: {
            result: [{ metric: { instance: "172.22.0.2:9100" }, value: [1765020000, "1.15"] }]
          }
        };
      }
      if (query.includes("kube_pod_status_phase")) {
        return {
          status: "success",
          data: {
            result: [
              { metric: { phase: "Running" }, value: [1765020000, "24"] },
              { metric: { phase: "Succeeded" }, value: [1765020000, "1"] }
            ]
          }
        };
      }
      if (query.includes("kube_pod_status_ready")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "24"] }] } };
      }
      if (query.includes("kube_pod_container_status_restarts_total")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "2"] }] } };
      }
      if (query === "kube_deployment_spec_replicas") {
        return {
          status: "success",
          data: {
            result: [
              { metric: { namespace: "nexops", deployment: "nexops-backend" }, value: [1765020000, "1"] }
            ]
          }
        };
      }
      if (query === "kube_deployment_status_replicas_available") {
        return {
          status: "success",
          data: {
            result: [
              { metric: { namespace: "nexops", deployment: "nexops-backend" }, value: [1765020000, "1"] }
            ]
          }
        };
      }
      if (query === "kube_deployment_status_replicas_unavailable") {
        return {
          status: "success",
          data: {
            result: [
              { metric: { namespace: "nexops", deployment: "nexops-backend" }, value: [1765020000, "0"] }
            ]
          }
        };
      }
      if (query.includes("sum by (method, route, status_code)")) {
        return {
          status: "success",
          data: {
            result: [
              {
                metric: { method: "GET", route: "/health", status_code: "200" },
                value: [1765020000, "0.4"]
              }
            ]
          }
        };
      }
      if (query.includes("histogram_quantile(0.50")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "4.2"] }] } };
      }
      if (query.includes("histogram_quantile(0.95")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "14.25"] }] } };
      }
      if (query.includes("histogram_quantile(0.99")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "22.1"] }] } };
      }
      if (query.includes("cloudops_http_active_requests")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "1"] }] } };
      }
      if (query.includes("cloudops_process_process_resident_memory_bytes")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "75000000"] }] } };
      }
      if (query.includes("cloudops_process_nodejs_heap_size_used_bytes")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "32000000"] }] } };
      }
      if (query.includes("cloudops_process_nodejs_eventloop_lag_p99_seconds")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "1.8"] }] } };
      }
      if (query.includes("cloudops_process_process_cpu_seconds_total")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "0.012"] }] } };
      }
      if (query.includes("cloudops_http_errors_total")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "0.5"] }] } };
      }
      if (query.includes("status_code=~\"5..\"")) {
        return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "0"] }] } };
      }
      return { status: "success", data: { result: [{ metric: {}, value: [1765020000, "2.4"] }] } };
    }
    throw new Error(`Unexpected Prometheus path: ${reqPath}`);
  };
}

describe("Monitoring Service & Internal Metrics Security", () => {
  it("blocks /metrics on the public app when metricsInternalOnly is true while serving on internal metrics app", async () => {
    const publicApp = createApp({ metricsInternalOnly: true });
    const blockedRes = await request(publicApp).get("/metrics");
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe("METRICS_INTERNAL_ONLY");

    const metricsApp = createMetricsApp();
    const internalRes = await request(metricsApp).get("/metrics");
    expect(internalRes.status).toBe(200);
    expect(internalRes.text).toContain("cloudops_http_requests_total");
  });

  it("avoids high-cardinality route labels for unmatched paths", async () => {
    const app = createApp();
    await request(app).get("/definitely-does-not-exist-random-12345");
    const res = await request(app).get("/metrics");
    expect(res.status).toBe(200);
    expect(res.text).not.toContain("definitely-does-not-exist-random-12345");
    expect(res.text).toContain('route="unmatched"');
  });

  it("returns not_configured when PROMETHEUS_URL is unset", async () => {
    const status = await getMonitoringStatus({ prometheusUrl: "" });
    expect(status.status).toBe("not_configured");
    expect(status.connected).toBe(false);

    const targets = await getMonitoringTargets({}, { prometheusUrl: "" });
    expect(targets.status).toBe("not_configured");
    expect(targets.targets).toEqual([]);
  });

  it("queries status, targets, cluster, metrics, and alerts from Prometheus HTTP API", async () => {
    const opts = {
      prometheusUrl: "http://kube-prometheus-stack-prometheus.monitoring.svc.cluster.local:9090",
      fetcher: createMockPromFetcher(),
      nowMs: 1765020120 * 1000
    };

    const status = await getMonitoringStatus(opts);
    expect(status.connected).toBe(true);
    expect(status.version).toBe("3.16.0");
    expect(status.targetsSummary).toEqual({ total: 2, up: 2, down: 0, unknown: 0 });
    expect(status.alertsSummary).toEqual({
      total: 1,
      firing: 1,
      actionableFiring: 0,
      pending: 0
    });

    const targets = await getMonitoringTargets({ state: "active" }, opts);
    expect(targets.connected).toBe(true);
    expect(targets.targets).toHaveLength(2);
    expect(targets.targets[0].job).toBe("nexops-backend-metrics");

    const cluster = await getMonitoringCluster(opts);
    expect(cluster.connected).toBe(true);
    expect(cluster.cluster.cpuUtilizationPercent).toBe(18.5);
    expect(cluster.cluster.memoryUtilizationPercent).toBe(46.2);
    expect(cluster.nodes.ready).toBe(1);
    expect(cluster.pods.running).toBe(24);
    expect(cluster.deployments.healthy).toBe(1);

    const metrics = await getMonitoringMetrics({ window: "1h" }, opts);
    expect(metrics.connected).toBe(true);
    expect(metrics.backend.requestRatePerSec).toBe(2.4);
    expect(metrics.backend.latencyP95Ms).toBe(14.25);
    expect(metrics.series).toHaveLength(2);
    expect(metrics.routes).toHaveLength(1);

    const alerts = await getMonitoringAlerts(opts);
    expect(alerts.connected).toBe(true);
    expect(alerts.ruleGroups).toHaveLength(1);
    expect(alerts.alerts[0].isWatchdog).toBe(true);
  });

  it("validates query params on /api/v1/monitoring/targets and /api/v1/monitoring/metrics", async () => {
    const app = createApp();
    const badTargets = await request(app).get("/api/v1/monitoring/targets?state=invalid");
    expect(badTargets.status).toBe(400);
    expect(badTargets.body.error.code).toBe("VALIDATION_ERROR");

    const badWindow = await request(app).get("/api/v1/monitoring/metrics?window=99d");
    expect(badWindow.status).toBe(400);
    expect(badWindow.body.error.code).toBe("VALIDATION_ERROR");

    const okStatus = await request(app).get("/api/v1/monitoring/status");
    expect(okStatus.status).toBe(200);
    expect(okStatus.body.status).toBe("not_configured");
  });
});
