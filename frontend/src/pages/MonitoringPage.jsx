import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Boxes,
  Clock,
  Cpu,
  Gauge,
  HardDrive,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { api } from "../api/endpoints.js";
import { formatBytes, formatTimestamp, formatUptime } from "../api/formatters.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

const TIME_WINDOWS = ["15m", "30m", "1h", "3h", "6h"];
const AUTO_REFRESH_OPTIONS = [
  { label: "Off", ms: 0 },
  { label: "15s", ms: 15_000 },
  { label: "30s", ms: 30_000 }
];

function toMegabytes(bytes) {
  return Number(((bytes || 0) / (1024 * 1024)).toFixed(2));
}

function formatNumber(value, decimals = 2, suffix = "") {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Number(value).toFixed(decimals)}${suffix}`;
}

function formatSeriesTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function MonitoringPage() {
  const { refreshKey } = useApiStatus();
  const [windowKey, setWindowKey] = useState("1h");
  const [autoRefreshMs, setAutoRefreshMs] = useState(30_000);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [state, setState] = useState({
    runtime: null,
    status: null,
    cluster: null,
    metrics: null,
    targets: null,
    alerts: null
  });

  const loadMonitoring = useCallback(
    async (signal) => {
      try {
        setError(null);
        const opts = signal ? { signal } : {};
        const [runtime, status, cluster, metrics, targets, alerts] = await Promise.all([
          api.getMonitoring(opts),
          api.getMonitoringStatus(opts),
          api.getMonitoringCluster(opts),
          api.getMonitoringMetrics({ window: windowKey, ...opts }),
          api.getMonitoringTargets({ state: "active", ...opts }),
          api.getMonitoringAlerts(opts)
        ]);
        if (!signal?.aborted) {
          setState({ runtime, status, cluster, metrics, targets, alerts });
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (!signal?.aborted) {
          setError(err);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [windowKey]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadMonitoring(controller.signal);
    return () => controller.abort();
  }, [loadMonitoring, refreshKey]);

  useEffect(() => {
    if (!autoRefreshMs) return undefined;
    const timer = setInterval(() => {
      loadMonitoring();
    }, autoRefreshMs);
    return () => clearInterval(timer);
  }, [autoRefreshMs, loadMonitoring]);

  if (loading && !state.runtime) {
    return <LoadingState label="Collecting Prometheus and runtime metrics..." />;
  }
  if (error && !state.runtime) {
    return <ErrorState error={error} onRetry={() => loadMonitoring()} />;
  }

  const runtime = state.runtime || {};
  const proc = runtime.process || {};
  const host = runtime.host || {};
  const http = runtime.http || {};
  const promStatus = state.status || runtime.prometheus || {};
  const clusterData = state.cluster || {};
  const clusterStats = clusterData.cluster || {};
  const nodesData = clusterData.nodes || { total: 0, ready: 0, items: [] };
  const podsData = clusterData.pods || {
    total: 0,
    ready: 0,
    running: 0,
    pending: 0,
    failed: 0,
    restartsTotal: 0
  };
  const deploymentsData = clusterData.deployments || {
    total: 0,
    healthy: 0,
    unavailableReplicas: 0,
    items: []
  };
  const promMetrics = state.metrics || {};
  const backendProm = promMetrics.backend || {};
  const targetsData = state.targets || {
    summary: { total: 0, up: 0, down: 0, unknown: 0 },
    targets: []
  };
  const alertsData = state.alerts || {
    summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
    alerts: [],
    ruleGroups: []
  };

  const memoryChartData = [
    { name: "RSS", mb: toMegabytes(proc.rssBytes) },
    { name: "Heap Total", mb: toMegabytes(proc.heapTotalBytes) },
    { name: "Heap Used", mb: toMegabytes(proc.heapUsedBytes) },
    { name: "External", mb: toMegabytes(proc.externalBytes) }
  ];

  const routeChartData = (http.routeBreakdown || []).slice(0, 8);
  const seriesChartData = (promMetrics.series || []).map((point) => ({
    ...point,
    timeLabel: formatSeriesTime(point.timestamp)
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Monitoring & Telemetry
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live Kubernetes cluster metrics, Prometheus scrape targets, alert rules, and
            NexOps API telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {promStatus.version && (
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300">
              Prometheus v{promStatus.version}
            </span>
          )}
          <StatusBadge status={runtime.status || "ok"} label="API Healthy" />
          <StatusBadge
            status={promStatus.status || "not_configured"}
            label={
              promStatus.connected
                ? "Prometheus: Connected"
                : `Prometheus: ${promStatus.status || "not_configured"}`
            }
          />
          <select
            aria-label="Metrics time window"
            value={windowKey}
            onChange={(e) => setWindowKey(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200"
          >
            {TIME_WINDOWS.map((win) => (
              <option key={win} value={win}>
                Window: {win}
              </option>
            ))}
          </select>
          <select
            aria-label="Auto refresh interval"
            value={autoRefreshMs}
            onChange={(e) => setAutoRefreshMs(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200"
          >
            {AUTO_REFRESH_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.ms}>
                Auto: {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadMonitoring()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Prometheus Connection Notice */}
      {!promStatus.connected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-800 dark:text-amber-300">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-semibold">
              Prometheus Server:{" "}
              {promStatus.status === "not_configured" ? "Not Configured" : "Unavailable"}
            </span>
            <span className="font-mono text-xs opacity-85">{promStatus.url || "PROMETHEUS_URL unset"}</span>
          </div>
          <p className="mt-1 text-xs opacity-90">
            {promStatus.reason ||
              "Configure PROMETHEUS_URL to view cluster metrics, scrape targets, and alert rules."}
          </p>
        </div>
      )}

      {/* Cluster & Prometheus Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Cluster CPU Usage"
          value={
            promStatus.connected
              ? formatNumber(clusterStats.cpuUtilizationPercent, 1, "%")
              : "—"
          }
          subtitle={
            promStatus.connected
              ? `Nodes ready: ${nodesData.ready ?? 0}/${nodesData.total ?? 0}`
              : "Requires Prometheus"
          }
          icon={Cpu}
          badge={
            promStatus.connected ? (
              <StatusBadge status={nodesData.ready > 0 ? "ready" : "warning"} />
            ) : null
          }
        />
        <MetricCard
          title="Cluster Memory Usage"
          value={
            promStatus.connected
              ? formatNumber(clusterStats.memoryUtilizationPercent, 1, "%")
              : "—"
          }
          subtitle={
            clusterStats.memoryTotalBytes
              ? `${formatBytes(clusterStats.memoryUsedBytes)} / ${formatBytes(clusterStats.memoryTotalBytes)}`
              : "Node Exporter memory"
          }
          icon={HardDrive}
        />
        <MetricCard
          title="Pod & Deployment Health"
          value={
            promStatus.connected
              ? `${podsData.ready ?? 0}/${podsData.total ?? 0} Pods`
              : "—"
          }
          subtitle={
            promStatus.connected
              ? `${deploymentsData.healthy ?? 0}/${deploymentsData.total ?? 0} deployments healthy · ${podsData.restartsTotal ?? 0} restarts`
              : "kube-state-metrics"
          }
          icon={Boxes}
        />
        <MetricCard
          title="Targets & Alerts"
          value={
            promStatus.connected
              ? `${targetsData.summary?.up ?? 0}/${targetsData.summary?.total ?? 0} Up`
              : "—"
          }
          subtitle={
            promStatus.connected
              ? `Actionable firing: ${alertsData.summary?.actionableFiring ?? 0} · Pending: ${alertsData.summary?.pending ?? 0}`
              : "Scrape targets & Alertmanager"
          }
          icon={Radio}
          badge={
            promStatus.connected ? (
              <StatusBadge
                status={
                  (alertsData.summary?.actionableFiring ?? 0) > 0
                    ? "warning"
                    : (targetsData.summary?.down ?? 0) > 0
                      ? "warning"
                      : "healthy"
                }
                label={
                  (alertsData.summary?.actionableFiring ?? 0) > 0
                    ? `${alertsData.summary.actionableFiring} Alerting`
                    : "Healthy"
                }
              />
            ) : null
          }
        />
      </div>

      {/* Backend API Metrics Cards (Prometheus + Direct Runtime Fallback) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Backend Request Rate"
          value={
            promMetrics.connected && backendProm.requestRatePerSec !== null
              ? `${formatNumber(backendProm.requestRatePerSec, 3)} req/s`
              : `${http.totalRequests ?? 0} total`
          }
          subtitle={`In-flight: ${backendProm.activeRequests ?? 0} · Uptime: ${formatUptime(runtime.uptimeSeconds)}`}
          icon={Activity}
        />
        <MetricCard
          title="HTTP Error Rate"
          value={
            promMetrics.connected && backendProm.errorRatePercent !== null
              ? `${formatNumber(backendProm.errorRatePercent, 2)}%`
              : `${http.errorRatePercent ?? 0}%`
          }
          subtitle={`5xx rate: ${formatNumber(backendProm.error5xxRatePerSec ?? 0, 4)}/s · Local errors: ${http.totalErrors ?? 0}`}
          icon={ShieldAlert}
        />
        <MetricCard
          title="API Response Latency"
          value={
            promMetrics.connected && backendProm.latencyP95Ms !== null
              ? `${formatNumber(backendProm.latencyP95Ms, 2)} ms`
              : http.avgLatencyMs !== null && http.avgLatencyMs !== undefined
                ? `${http.avgLatencyMs} ms avg`
                : "—"
          }
          subtitle={
            promMetrics.connected
              ? `P50: ${formatNumber(backendProm.latencyP50Ms, 2)} ms · P99: ${formatNumber(backendProm.latencyP99Ms, 2)} ms`
              : "Histogram quantiles from Prometheus"
          }
          icon={Gauge}
        />
        <MetricCard
          title="Process RSS & Host Load"
          value={formatBytes(backendProm.rssBytes ?? proc.rssBytes)}
          subtitle={`Heap: ${formatBytes(backendProm.heapUsedBytes ?? proc.heapUsedBytes)} · Load: ${host.loadAvg1m ?? "—"}`}
          icon={Clock}
        />
      </div>

      {/* Prometheus Time-Series Charts */}
      {promMetrics.connected && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="card-surface p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Backend HTTP Request Rate ({windowKey})
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Live Prometheus range query: rate(cloudops_http_requests_total[5m])
            </p>
            {seriesChartData.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="Waiting for Prometheus Time-Series Samples"
                description="Prometheus will populate trend samples after initial scrapes complete."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={seriesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="requestRatePerSec"
                      name="Requests/sec"
                      stroke="#0ea5e9"
                      fill="#0ea5e9"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="card-surface p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Backend P95 Latency ({windowKey})
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Live Prometheus histogram quantile (ms)
            </p>
            {seriesChartData.length === 0 ? (
              <EmptyState
                icon={Gauge}
                title="No Latency Series Yet"
                description="Send requests to NexOps API to populate histogram buckets."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={seriesChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                    <XAxis dataKey="timeLabel" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit=" ms" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="latencyP95Ms"
                      name="P95 Latency (ms)"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Runtime Memory & Route Breakdown Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card-surface p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Node.js Process Memory (MB)
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Live snapshot from process.memoryUsage()
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={memoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" MB" />
                <Tooltip />
                <Bar dataKey="mb" name="Memory (MB)" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card-surface p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            HTTP Requests by Route
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Live prom-client counter breakdown
          </p>
          {routeChartData.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No Route Traffic Recorded Yet"
              description="Make API requests or refresh the dashboard to populate live prom-client route counters."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={routeChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="route" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="requests"
                    name="Requests"
                    fill="#0284c7"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="errors"
                    name="Errors"
                    fill="#f43f5e"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Node Health & Deployment Health */}
      {clusterData.connected && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Node Health
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {nodesData.ready}/{nodesData.total} Ready
              </span>
            </div>
            {nodesData.items.length === 0 ? (
              <EmptyState
                icon={Server}
                title="No Node Metrics"
                description="Node Exporter targets have not reported metrics yet."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-midnight-700 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Node</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">CPU</th>
                      <th className="py-2 pr-3 font-medium">Memory</th>
                      <th className="py-2 font-medium">Load 1m</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-800">
                    {nodesData.items.map((node) => (
                      <tr key={node.node}>
                        <td className="py-2 pr-3 font-mono text-slate-800 dark:text-slate-200">
                          {node.node}
                        </td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={node.ready ? "ready" : "not_ready"} />
                        </td>
                        <td className="py-2 pr-3">{formatNumber(node.cpuPercent, 1, "%")}</td>
                        <td className="py-2 pr-3">{formatNumber(node.memoryPercent, 1, "%")}</td>
                        <td className="py-2">{formatNumber(node.load1m, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Deployment Health
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {deploymentsData.healthy}/{deploymentsData.total} Healthy
              </span>
            </div>
            {deploymentsData.items.length === 0 ? (
              <EmptyState
                icon={Boxes}
                title="No Deployment Metrics"
                description="kube-state-metrics has not reported deployments yet."
              />
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-midnight-700 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Deployment</th>
                      <th className="py-2 pr-3 font-medium">Namespace</th>
                      <th className="py-2 pr-3 font-medium">Replicas</th>
                      <th className="py-2 font-medium">Health</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-800">
                    {deploymentsData.items.map((dep) => {
                      const ok = dep.unavailable === 0 && dep.available >= dep.desired;
                      return (
                        <tr key={`${dep.namespace}/${dep.name}`}>
                          <td className="py-2 pr-3 font-mono text-slate-800 dark:text-slate-200">
                            {dep.name}
                          </td>
                          <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                            {dep.namespace}
                          </td>
                          <td className="py-2 pr-3 font-mono">
                            {dep.available}/{dep.desired}
                          </td>
                          <td className="py-2">
                            <StatusBadge status={ok ? "healthy" : "degraded"} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Scrape Targets & Alert Overview */}
      {promStatus.connected && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Prometheus Scrape Targets
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {targetsData.summary?.up ?? 0} up · {targetsData.summary?.down ?? 0} down
              </span>
            </div>
            {targetsData.targets.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No Active Scrape Targets"
                description="Prometheus did not return any active scrape targets."
              />
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-midnight-700 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Job</th>
                      <th className="py-2 pr-3 font-medium">Namespace</th>
                      <th className="py-2 pr-3 font-medium">Health</th>
                      <th className="py-2 font-medium">Scrape</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-800">
                    {targetsData.targets.map((target, idx) => (
                      <tr key={`${target.job}-${target.instance}-${idx}`}>
                        <td className="py-2 pr-3 font-mono text-slate-800 dark:text-slate-200">
                          <div>{target.job}</div>
                          <div className="text-[11px] text-slate-400">{target.instance}</div>
                        </td>
                        <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                          {target.namespace || "—"}
                        </td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={target.health} />
                        </td>
                        <td className="py-2 font-mono text-slate-600 dark:text-slate-300">
                          {target.lastScrapeDurationMs !== null
                            ? `${target.lastScrapeDurationMs} ms`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-ocean-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Alert Overview
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {alertsData.ruleGroups?.length ?? 0} rule groups loaded
              </span>
            </div>
            {alertsData.alerts.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="No Firing or Pending Alerts"
                description="All loaded Prometheus alert rules are currently inactive."
              />
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {alertsData.alerts.map((alert, idx) => (
                  <div
                    key={`${alert.name}-${idx}`}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-midnight-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {alert.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={alert.severity} />
                        <StatusBadge
                          status={alert.isWatchdog ? "info" : alert.state}
                          label={alert.isWatchdog ? "Watchdog" : undefined}
                        />
                      </div>
                    </div>
                    {alert.summary && (
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{alert.summary}</p>
                    )}
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      ns: {alert.namespace || "cluster"} · active: {formatTimestamp(alert.activeAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
