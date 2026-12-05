import {
  Activity,
  Box,
  Clock,
  Cloud,
  Database,
  GitBranch,
  Layers,
  Rocket
} from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatUptime } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

export function OverviewPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getOverview(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Loading platform overview..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const integrations = Object.entries(data.integrations || {});
  const counts = data.counts || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Platform Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live API telemetry, storage readiness, and integration health across CloudOps.
          </p>
        </div>
        <StatusBadge status={data.storage?.status} label="PostgreSQL: Phase 3 Pending" />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Registered Services"
          value={counts.services ?? "—"}
          subtitle={data.storage?.configured ? "Active in PostgreSQL" : "Awaiting Phase 3 DB"}
          icon={Layers}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Deployment Records"
          value={counts.deployments ?? "—"}
          subtitle={data.storage?.configured ? "Tracked releases" : "Awaiting Phase 3 DB"}
          icon={Rocket}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Pipeline Executions"
          value={counts.pipelineRuns ?? "—"}
          subtitle="CI/CD history store"
          icon={GitBranch}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Infra Resources"
          value={counts.infraResources ?? "—"}
          subtitle="Terraform / AWS inventory"
          icon={Cloud}
          badge={<StatusBadge status={data.integrations?.terraform?.status} />}
        />
      </div>

      {/* Live Runtime & Container Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard
          title="Backend Uptime"
          value={formatUptime(data.runtime?.uptimeSeconds)}
          subtitle={`HTTP Requests: ${data.runtime?.httpRequestsTotal ?? 0}`}
          icon={Clock}
          badge={<StatusBadge status="ok" label="Live" />}
        />
        <MetricCard
          title="Running Docker Containers"
          value={
            counts.dockerContainersRunning !== null &&
            counts.dockerContainersRunning !== undefined
              ? counts.dockerContainersRunning
              : "—"
          }
          subtitle={data.integrations?.docker?.message}
          icon={Box}
          badge={<StatusBadge status={data.integrations?.docker?.status} />}
        />
        <MetricCard
          title="Kubernetes Pods"
          value={counts.kubernetesPods ?? "—"}
          subtitle={
            data.integrations?.kubernetes?.connected
              ? "Cluster pods observed"
              : "Cluster not connected"
          }
          icon={Database}
          badge={<StatusBadge status={data.integrations?.kubernetes?.status} />}
        />
      </div>

      {/* Integration Connection Status */}
      <section className="card-surface p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Integration Connection Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time probe status for local and cloud infrastructure adapters.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {integrations.map(([key, item]) => (
            <div key={key} className="card-subtle flex flex-col justify-between gap-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {item.name}
                </span>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.message}
              </p>
              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                Target Phase: {item.phase}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Deployments & Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <EmptyState
          icon={Rocket}
          title="No Deployment Records Yet"
          badge={<StatusBadge status={data.storage?.status} />}
          description="Deployment history is persisted in PostgreSQL starting in Phase 3. No synthetic records are displayed."
        />
        <EmptyState
          icon={Activity}
          title="No Activity Events Yet"
          badge={<StatusBadge status={data.storage?.status} />}
          description="Platform deployment, pipeline, and system events will appear here once PostgreSQL persistence is enabled in Phase 3."
        />
      </div>
    </div>
  );
}
