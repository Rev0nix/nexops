import { useEffect, useState } from "react";
import {
  CheckCircle2,
  FolderGit2,
  GitBranch,
  GitMerge,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  TriangleAlert
} from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

function shortRev(rev) {
  if (!rev) return "—";
  return rev.length > 10 ? rev.slice(0, 7) : rev;
}

export function ArgoCdPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getArgoCdApplications(opts),
    []
  );
  const [selectedName, setSelectedName] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  const applications = data?.applications || [];
  const activeName =
    selectedName && applications.some((app) => app.name === selectedName)
      ? selectedName
      : applications[0]?.name || null;

  useEffect(() => {
    if (!data?.connected || !activeName) {
      setDetail(null);
      setDetailError(null);
      return undefined;
    }

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);

    api
      .getArgoCdApplication(activeName, { signal: controller.signal })
      .then((res) => {
        setDetail(res.application);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setDetailError(err.message || "Unable to load application details.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => controller.abort();
  }, [data?.connected, activeName, data?.timestamp]);

  if (loading && !data) return <LoadingState label="Connecting to Argo CD..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const summary = data.summary || {
    total: 0,
    synced: 0,
    outOfSync: 0,
    healthy: 0,
    degraded: 0
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Argo CD GitOps
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Declarative Git-to-cluster reconciliation, sync state, and application health.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.version && (
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300">
              {data.version.split("+")[0]}
            </span>
          )}
          <StatusBadge
            status={data.status}
            label={
              data.connected
                ? "Connected"
                : data.status === "not_configured"
                  ? "Not Configured"
                  : "Unavailable"
            }
          />
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {!data.connected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-300">
          <p className="font-semibold">
            Argo CD Status: {data.status === "not_configured" ? "Not Configured" : "Unavailable"}
          </p>
          <p className="mt-1 opacity-90">{data.reason}</p>
          {data.serverUrl && (
            <p className="mt-1 font-mono text-xs opacity-80">Server URL: {data.serverUrl}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="Applications" value={summary.total ?? 0} icon={GitMerge} />
        <MetricCard title="Synced" value={summary.synced ?? 0} icon={CheckCircle2} />
        <MetricCard title="OutOfSync" value={summary.outOfSync ?? 0} icon={TriangleAlert} />
        <MetricCard title="Healthy" value={summary.healthy ?? 0} icon={HeartPulse} />
      </div>

      {!data.connected || applications.length === 0 ? (
        <EmptyState
          icon={GitMerge}
          title={
            data.connected
              ? "No Argo CD Applications Found"
              : "Argo CD Integration Unavailable"
          }
          badge={
            <StatusBadge
              status={data.status}
              label={data.connected ? "Empty" : undefined}
            />
          }
          description={
            data.connected
              ? "Argo CD is connected, but no Application resources are visible to the configured account."
              : "Install Argo CD in the nexops-local cluster, configure a read-only token in Secret nexops-argocd-secret, and set ARGOCD_SERVER_URL to view live GitOps state."
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Applications Overview Table */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Applications ({applications.length})
            </h2>
            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Application</th>
                      <th className="px-4 py-3">Sync Status</th>
                      <th className="px-4 py-3">Health</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Destination</th>
                      <th className="px-4 py-3">Last Synced</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                    {applications.map((app) => {
                      const isSelected = app.name === activeName;
                      return (
                        <tr
                          key={app.name}
                          onClick={() => setSelectedName(app.name)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-ocean-500/5 dark:bg-ocean-500/10"
                              : "hover:bg-slate-50 dark:hover:bg-midnight-850/60"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {app.name}
                            </div>
                            <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              project: {app.project} · rev {shortRev(app.revision)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={app.syncStatus} label={app.syncStatus} />
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={app.healthStatus} label={app.healthStatus} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs text-slate-700 dark:text-slate-200">
                              {app.path || "—"} ({app.targetRevision})
                            </div>
                            <div className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                              {app.repoURL || "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                            {app.destination?.namespace || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {app.lastSyncedAt ? formatTimestamp(app.lastSyncedAt) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Application Detail View */}
          {activeName && (
            <section className="card-surface p-5 space-y-5">
              <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 dark:border-midnight-700 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Application Details: {activeName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Managed Kubernetes resources, policy configuration, and sync history.
                  </p>
                </div>
                {detail && (
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={detail.syncStatus} label={detail.syncStatus} />
                    <StatusBadge status={detail.healthStatus} label={detail.healthStatus} />
                  </div>
                )}
              </div>

              {detailLoading && !detail && (
                <LoadingState label={`Loading details for ${activeName}...`} />
              )}

              {detailError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs text-rose-600 dark:text-rose-400">
                  {detailError}
                </div>
              )}

              {detail && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="card-subtle p-3.5 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <FolderGit2 className="h-3.5 w-3.5 text-ocean-500" />
                        Repository Source
                      </div>
                      <p className="truncate font-mono text-slate-600 dark:text-slate-300">
                        {detail.repoURL || "—"}
                      </p>
                      <p className="font-mono text-slate-500 dark:text-slate-400">
                        {detail.path || "—"} @ {detail.targetRevision}
                      </p>
                    </div>

                    <div className="card-subtle p-3.5 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <GitBranch className="h-3.5 w-3.5 text-ocean-500" />
                        Target Destination
                      </div>
                      <p className="font-mono text-slate-600 dark:text-slate-300">
                        ns: {detail.destination?.namespace || "—"}
                      </p>
                      <p className="truncate font-mono text-slate-500 dark:text-slate-400">
                        {detail.destination?.server || "—"}
                      </p>
                    </div>

                    <div className="card-subtle p-3.5 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        <ShieldCheck className="h-3.5 w-3.5 text-ocean-500" />
                        Sync Policy & State
                      </div>
                      <p className="font-mono text-slate-600 dark:text-slate-300">
                        auto: {detail.automatedSync ? "enabled" : "manual"} · prune:{" "}
                        {detail.pruneEnabled ? "on" : "off"} · self-heal:{" "}
                        {detail.selfHealEnabled ? "on" : "off"}
                      </p>
                      <p className="font-mono text-slate-500 dark:text-slate-400">
                        revision: {shortRev(detail.revision)} ({detail.operationPhase || "—"})
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                        Managed Resources ({detail.resources?.length || 0})
                      </h3>
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-midnight-700">
                        <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-midnight-700">
                          <thead className="bg-slate-50 font-semibold uppercase text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                            <tr>
                              <th className="px-3 py-2">Resource</th>
                              <th className="px-3 py-2">Sync</th>
                              <th className="px-3 py-2">Health</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                            {(detail.resources || []).map((res) => (
                              <tr key={`${res.kind}-${res.namespace}-${res.name}`}>
                                <td className="px-3 py-2">
                                  <span className="font-medium text-slate-900 dark:text-white">
                                    {res.kind}/{res.name}
                                  </span>
                                  <span className="block font-mono text-[11px] text-slate-400">
                                    ns: {res.namespace || "cluster"}
                                  </span>
                                </td>
                                <td className="px-3 py-2">
                                  <StatusBadge status={res.status} label={res.status} />
                                </td>
                                <td className="px-3 py-2">
                                  <StatusBadge status={res.healthStatus} label={res.healthStatus} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
                        Recent Sync History ({detail.history?.length || 0})
                      </h3>
                      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 px-3 dark:divide-midnight-700 dark:border-midnight-700">
                        {(detail.history || []).length === 0 ? (
                          <p className="py-3 text-xs text-slate-500 dark:text-slate-400">
                            No recorded sync history yet.
                          </p>
                        ) : (
                          detail.history.map((entry) => (
                            <div
                              key={`${entry.id}-${entry.revision}`}
                              className="flex items-center justify-between gap-2 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-mono font-medium text-slate-900 dark:text-white">
                                  #{entry.id} · {shortRev(entry.revision)}
                                </span>
                              </div>
                              <span className="text-slate-500 dark:text-slate-400">
                                {entry.deployedAt ? formatTimestamp(entry.deployedAt) : "—"}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
