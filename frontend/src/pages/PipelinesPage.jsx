import { ExternalLink, GitBranch, GitCommitHorizontal } from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

export function PipelinesPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getPipelines(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Loading CI/CD pipelines..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const items = data.items || [];
  const gh = data.githubActions || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            CI/CD Pipelines
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            GitHub Actions workflow telemetry and local execution history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={gh.status} label={`GitHub: ${gh.status || "unavailable"}`} />
          <StatusBadge status={data.storage?.status} label="DB Store: Phase 3" />
        </div>
      </div>

      {/* Integration Status Banner */}
      <div className="card-surface p-4 text-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">
              Repository:{" "}
            </span>
            <span className="font-mono text-ocean-600 dark:text-ocean-400">
              {gh.repo || "Not configured"}
            </span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {gh.reason || "Connected to GitHub Actions REST API"}
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No Pipeline Executions Found"
          badge={<StatusBadge status={gh.status} />}
          description="GitHub Actions workflows are scheduled for Phase 5 and PostgreSQL run persistence for Phase 3. Once workflows run on GitHub or are persisted locally, executions and stage details will appear here."
        />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Pipeline</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Commit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                {items.map((run) => (
                  <tr
                    key={run.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {run.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {run.branch}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                        {run.commitSha}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={run.conclusion || run.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatTimestamp(run.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {run.url ? (
                        <a
                          href={run.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-ocean-600 hover:underline dark:text-ocean-400"
                        >
                          View <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
