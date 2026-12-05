import { useState } from "react";
import { GitBranch, GitCommitHorizontal, Plus } from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

export function PipelinesPage() {
  const { triggerRefresh } = useApiStatus();
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getPipelines(opts),
    []
  );

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    pipelineName: "cloudops-ci",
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

      {/* Integration Status Banner */}
      <div className="card-surface p-4 text-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">
              GitHub Repository:{" "}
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
          description="No pipeline runs have been recorded in PostgreSQL yet. Record a pipeline execution above or configure GitHub Actions in Phase 5."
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
    </div>
  );
}
