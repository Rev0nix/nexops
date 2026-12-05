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
  const nodes = data.nodes || [];
  const namespaces = data.namespaces || [];
  const pods = data.pods || [];
  const deployments = data.deployments || [];
  const services = data.services || [];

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
        <div className="flex flex-wrap items-center gap-2">
          {data.cluster?.gitVersion && (
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300">
              K8s {data.cluster.gitVersion}
            </span>
          )}
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300">
            ns: {data.namespace}
          </span>
          <StatusBadge
            status={data.status}
            label={data.connected ? "Connected" : "Not Connected"}
          />
        </div>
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

      {!data.connected ? (
        <EmptyState
          icon={Server}
          title="Kubernetes Resources Unavailable"
          badge={<StatusBadge status={data.status} label="Not Connected" />}
          description="Deploy NexOps to the nexops-local kind cluster with in-cluster RBAC enabled to inspect live nodes, namespaces, pods, deployments, and services."
        />
      ) : (
        <div className="space-y-6">
          {/* Deployments Table */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Deployments ({deployments.length})
            </h2>
            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Deployment</th>
                      <th className="px-4 py-3">Ready</th>
                      <th className="px-4 py-3">Updated</th>
                      <th className="px-4 py-3">Available</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                    {deployments.map((dep) => (
                      <tr key={dep.name}>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {dep.name}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {dep.readyReplicas}/{dep.replicas}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {dep.updatedReplicas}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {dep.availableReplicas}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={dep.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Pods Table */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pods ({pods.length})
            </h2>
            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Pod</th>
                      <th className="px-4 py-3">Phase</th>
                      <th className="px-4 py-3">Readiness</th>
                      <th className="px-4 py-3">Restarts</th>
                      <th className="px-4 py-3">Node</th>
                      <th className="px-4 py-3">Resources</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                    {pods.map((pod) => (
                      <tr key={pod.name}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {pod.name}
                          </div>
                          <div className="font-mono text-xs text-slate-400">
                            {pod.podIP || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={pod.phase === "Running" ? "running" : pod.phase}
                            label={pod.phase}
                          />
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{pod.ready}</td>
                        <td className="px-4 py-3 font-mono text-xs">{pod.restarts}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {pod.nodeName || "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {(pod.resources || [])
                            .map((r) =>
                              r.requests
                                ? `${r.requests.cpu || "-"} / ${r.requests.memory || "-"}`
                                : "—"
                            )
                            .join(", ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Services & Nodes */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="card-surface p-5">
              <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Services ({services.length})
              </h2>
              <div className="divide-y divide-slate-200 dark:divide-midnight-700">
                {services.map((svc) => (
                  <div
                    key={svc.name}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {svc.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {svc.type} · {svc.clusterIP}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-ocean-600 dark:text-ocean-400">
                      {(svc.ports || [])
                        .map((p) =>
                          p.nodePort ? `${p.port}:${p.nodePort}/${p.protocol}` : `${p.port}/${p.protocol}`
                        )
                        .join(", ")}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="card-surface p-5">
              <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Nodes ({nodes.length}) & Namespaces ({namespaces.length})
              </h2>
              <div className="space-y-3">
                {nodes.map((node) => (
                  <div
                    key={node.name}
                    className="card-subtle flex items-center justify-between gap-3 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {node.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {node.kubeletVersion} · {node.cpuCapacity} CPU · {node.memoryCapacity}
                      </p>
                    </div>
                    <StatusBadge status={node.status} />
                  </div>
                ))}
                {namespaces.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {namespaces.map((ns) => (
                      <span
                        key={ns.name}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-800 dark:text-slate-300"
                      >
                        {ns.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
