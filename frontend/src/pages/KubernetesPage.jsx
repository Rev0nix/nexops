import { Boxes, Cpu, FolderKanban, Network, Server } from "lucide-react";
import { api } from "../api/endpoints.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

export function KubernetesPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getKubernetes(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Checking Kubernetes cluster..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const summary = data.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Kubernetes Cluster
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cluster nodes, namespaces, pods, deployments, and services.
          </p>
        </div>
        <StatusBadge
          status={data.status}
          label={data.connected ? "Connected" : "Not Connected"}
        />
      </div>

      {!data.connected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-300">
          <p className="font-semibold">Cluster Status: Not Connected</p>
          <p className="mt-1 opacity-90">{data.reason}</p>
          <p className="mt-1 font-mono text-xs opacity-80">
            Target Namespace: {data.namespace}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard title="Nodes" value={summary.nodes ?? 0} icon={Cpu} />
        <MetricCard title="Namespaces" value={summary.namespaces ?? 0} icon={FolderKanban} />
        <MetricCard title="Pods" value={summary.pods ?? 0} icon={Boxes} />
        <MetricCard title="Deployments" value={summary.deployments ?? 0} icon={Server} />
        <MetricCard title="Services" value={summary.services ?? 0} icon={Network} />
      </div>

      <EmptyState
        icon={Server}
        title="Kubernetes Resources Unavailable"
        badge={<StatusBadge status={data.status} label="Not Connected" />}
        description="Local Kubernetes deployment with kind is scheduled for Phase 6. Once connected via in-cluster ServiceAccount or kubeconfig, live nodes, namespaces, pods, deployments, and services will render here."
      />
    </div>
  );
}
