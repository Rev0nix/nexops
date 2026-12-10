import { useState } from "react";
import { ExternalLink, GitBranch, GitCommitHorizontal, Plus } from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";
import { getSafeGitHubWorkflowRunUrl } from "../utils/githubWorkflowUrl.js";

export function PipelinesPage() {
  const { triggerRefresh } = useApiStatus();
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getPipelines(opts),
    []
  );

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    pipelineName: "nexops-ci",
    branch: "main",
    commitSha: "a1b2c3d",
    status: "succeeded"
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  if (loading && !data) return <LoadingState label="Loading CI/CD pipelines..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const items = data.items || [];
  const gh = data.githubActions || {};
  const ghRuns = Array.isArray(gh.runs) ? gh.runs : [];
  const ghConnected = Boolean(gh.connected);

  async function handleRecordRun(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createPipelineRun({
        pipelineName: form.pipelineName,
        branch: form.branch,
        commitSha: form.commitSha,
        status: form.status,
        triggerType: "manual",
        stages: [
          { stageName: "lint", stageOrder: 1, status: "succeeded", durationMs: 1200 },
          { stageName: "test", stageOrder: 2, status: "succeeded", durationMs: 3100 },
          { stageName: "build", stageOrder: 3, status: form.status === "failed" ? "failed" : "succeeded", durationMs: 4200 }
        ]
      });
      setShowForm(false);
      triggerRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            CI/CD Pipelines
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Persisted pipeline execution history, stages, and GitHub Actions telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={gh.status} label={`GitHub: ${gh.status || "unavailable"}`} />
          <StatusBadge status={data.storage?.status} label="PostgreSQL: Connected" />
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ocean-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-ocean-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Pipeline Run
          </button>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {formError}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleRecordRun} className="card-surface space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Record Pipeline Execution
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Pipeline name"
              value={form.pipelineName}
              onChange={(e) => setForm({ ...form, pipelineName: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <input
              type="text"
              required
              placeholder="Branch"
              value={form.branch}
              onChange={(e) => setForm({ ...form, branch: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <input
              type="text"
              required
              minLength={7}
              placeholder="Commit SHA (min 7 chars)"
              value={form.commitSha}
              onChange={(e) => setForm({ ...form, commitSha: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="succeeded">succeeded</option>
              <option value="in_progress">in_progress</option>
              <option value="queued">queued</option>
              <option value="failed">failed</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-ocean-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-ocean-700 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Pipeline Run"}
            </button>
          </div>
        </form>
      )}

      {/* Live GitHub Actions Section */}
      <section className="space-y-3">
        <div className="card-surface p-4 text-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                GitHub Actions Workflow Runs
              </h2>
              <span className="font-mono text-xs text-ocean-600 dark:text-ocean-400">
                {gh.repo || "Not configured"}
              </span>
              <StatusBadge status={gh.status} />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {ghConnected
                ? `${ghRuns.length} recent workflow run(s) from GitHub Actions REST API`
                : gh.reason || "GitHub Actions integration is not connected"}
            </span>
          </div>
        </div>

        {!ghConnected ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-300">
            <p className="font-semibold">
              GitHub Actions {gh.status === "not_configured" ? "Not Configured" : "Unavailable"}
            </p>
            <p className="mt-1 opacity-90">
              {gh.reason || "Unable to retrieve live workflow runs from the GitHub Actions API."}
            </p>
          </div>
        ) : ghRuns.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No GitHub Actions Runs Found"
            description={`Connected to ${gh.repo || "GitHub Actions"}, and no recent workflow runs were returned.`}
          />
        ) : (
          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Workflow</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Commit</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Conclusion</th>
                    <th className="px-4 py-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                  {ghRuns.map((run) => {
                    const safeUrl = getSafeGitHubWorkflowRunUrl(run.url, gh.repo);
                    return (
                      <tr
                        key={run.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                      >
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-ocean-600 hover:underline dark:text-ocean-400"
                            >
                              <span>{run.name || "Workflow Run"}</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : (
                            <span>{run.name || "Workflow Run"}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                          {run.branch || "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <GitCommitHorizontal className="h-3.5 w-3.5" />
                            {run.commitSha ? String(run.commitSha).slice(0, 7) : "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={run.status} />
                        </td>
                        <td className="px-4 py-3">
                          {run.conclusion ? (
                            <StatusBadge status={run.conclusion} />
                          ) : (
                            <span className="text-xs text-slate-400">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatTimestamp(run.updatedAt || run.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Persisted PostgreSQL Pipeline Runs Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Recorded Local Pipeline Executions ({items.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Persisted in PostgreSQL
          </span>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No Local Pipeline Executions Recorded"
            description="No manual or local pipeline runs have been recorded in PostgreSQL yet. Use Record Pipeline Run above to log a local execution."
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
                    <th className="px-4 py-3">Stages</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                  {items.map((run) => (
                    <tr
                      key={run.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                    >
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {run.pipelineName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {run.branch}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <GitCommitHorizontal className="h-3.5 w-3.5" />
                          {String(run.commitSha || "").slice(0, 7)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {(run.stages || []).length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            run.stages.map((st) => (
                              <StatusBadge
                                key={st.id}
                                status={st.status}
                                label={st.stageName}
                              />
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={run.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {formatTimestamp(run.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
