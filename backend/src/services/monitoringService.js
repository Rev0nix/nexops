import { config } from "../config/env.js";
import { getMonitoringSnapshot } from "./metricsService.js";

export async function checkPrometheusStatus(prometheusUrl = config.PROMETHEUS_URL) {
  if (!prometheusUrl) {
    return {
      status: "not_configured",
      connected: false,
      url: null,
      reason:
        "PROMETHEUS_URL is not configured. Prometheus & Grafana provisioning is scheduled for Phase 8."
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const target = `${prometheusUrl.replace(/\/$/, "")}/api/v1/status/buildinfo`;
    const response = await fetch(target, { signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        status: "unavailable",
        connected: false,
        url: prometheusUrl,
        reason: `Prometheus responded with HTTP ${response.status}`
      };
    }

    const payload = await response.json();
    return {
      status: "connected",
      connected: true,
      url: prometheusUrl,
      version: payload?.data?.version || null,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      url: prometheusUrl,
      reason: `Prometheus unreachable: ${err.message}`
    };
  }
}

export async function getMonitoringData() {
  const [snapshot, prometheus] = await Promise.all([
    getMonitoringSnapshot(),
    checkPrometheusStatus()
  ]);

  return {
    status: "ok",
    metricsSource: "prom-client (live runtime & HTTP instrumentation)",
    prometheus,
    ...snapshot
  };
}
