import { Activity, Clock, Cpu, HardDrive, ShieldAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { api } from "../api/endpoints.js";
import { formatBytes, formatUptime } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

function toMegabytes(bytes) {
  return Number(((bytes || 0) / (1024 * 1024)).toFixed(2));
}

export function MonitoringPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getMonitoring(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Collecting runtime metrics..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const proc = data.process || {};
  const host = data.host || {};
  const http = data.http || {};
  const prometheus = data.prometheus || {};

  const memoryChartData = [
    { name: "RSS", mb: toMegabytes(proc.rssBytes) },
    { name: "Heap Total", mb: toMegabytes(proc.heapTotalBytes) },
    { name: "Heap Used", mb: toMegabytes(proc.heapUsedBytes) },
    { name: "External", mb: toMegabytes(proc.externalBytes) }
  ];

  const routeChartData = (http.routeBreakdown || []).slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Monitoring & Telemetry
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real process memory, host CPU load, and Prometheus HTTP metrics from{" "}
            <span className="font-mono">/metrics</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={data.status} label="API Healthy" />
          <StatusBadge
            status={prometheus.status}
            label={`Prometheus: ${prometheus.status || "not_configured"}`}
          />
        </div>
      </div>

      {/* Prometheus Integration Status */}
      {!prometheus.connected && (
        <div className="card-surface p-4 text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-semibold text-slate-900 dark:text-white">
              Prometheus Server
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {prometheus.reason}
            </span>
          </div>
        </div>
      )}

      {/* Real Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Process Uptime"
          value={formatUptime(data.uptimeSeconds)}
          subtitle={`Node ${proc.nodeVersion || ""} (PID ${proc.pid || "—"})`}
          icon={Clock}
          badge={<StatusBadge status="ok" />}
        />
        <MetricCard
          title="HTTP Requests"
          value={http.totalRequests ?? 0}
          subtitle={
            http.avgLatencyMs !== null && http.avgLatencyMs !== undefined
              ? `Avg latency: ${http.avgLatencyMs} ms`
              : "No timed requests yet"
          }
          icon={Activity}
        />
        <MetricCard
          title="Error Rate"
          value={`${http.errorRatePercent ?? 0}%`}
          subtitle={`4xx/5xx responses: ${http.totalErrors ?? 0}`}
          icon={ShieldAlert}
        />
        <MetricCard
          title="Process RSS Memory"
          value={formatBytes(proc.rssBytes)}
          subtitle={`Host Load (1m): ${host.loadAvg1m ?? "—"} · ${host.cpuCount ?? "—"} vCPU`}
          icon={Cpu}
        />
      </div>

      {/* Host Memory Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard
          title="Heap Used / Total"
          value={`${formatBytes(proc.heapUsedBytes)} / ${formatBytes(proc.heapTotalBytes)}`}
          subtitle="V8 heap allocation"
          icon={HardDrive}
        />
        <MetricCard
          title="Host Free / Total RAM"
          value={`${formatBytes(host.freeMemoryBytes)} / ${formatBytes(host.totalMemoryBytes)}`}
          subtitle={`${host.platform || ""} (${host.arch || ""})`}
          icon={HardDrive}
        />
        <MetricCard
          title="CPU Time (User / Sys)"
          value={`${Math.round((proc.cpuUserMicros || 0) / 1000)} ms / ${Math.round(
            (proc.cpuSystemMicros || 0) / 1000
          )} ms`}
          subtitle="Measured via process.cpuUsage()"
          icon={Cpu}
        />
      </div>

      {/* Charts */}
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
    </div>
  );
}
