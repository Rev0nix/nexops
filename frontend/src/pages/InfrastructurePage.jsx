import { useState } from "react";
import { Cloud, FileCode2, GitFork, Plus, ShieldCheck } from "lucide-react";
import { api } from "../api/endpoints.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

export function InfrastructurePage() {
  const { triggerRefresh } = useApiStatus();
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getInfrastructure(opts),
    []
  );

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    resourceName: "",
    resourceType: "postgres-volume",
    provider: "docker",
    environment: "development",
    status: "active",
    region: "local"
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  if (loading && !data) return <LoadingState label="Inspecting infrastructure state..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const terraform = data.terraform || {};
  const aws = data.aws || {};
  const argocd = data.argocd || {};
  const resources = data.resources || [];

  async function handleCreateResource(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createInfraResource({
        resourceName: form.resourceName,
        resourceType: form.resourceType,
        provider: form.provider,
        environment: form.environment,
        status: form.status,
        ...(form.region ? { region: form.region } : {})
      });
      setForm({ ...form, resourceName: "" });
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
            Infrastructure & Cloud
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tracked infrastructure inventory, Terraform status, and AWS guardrails.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="info" label={`Env: ${data.environment || "development"}`} />
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ocean-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-ocean-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Track Resource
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
        <form onSubmit={handleCreateResource} className="card-surface space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Track Infrastructure Resource
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              placeholder="Resource name"
              value={form.resourceName}
              onChange={(e) => setForm({ ...form, resourceName: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <input
              type="text"
              required
              placeholder="Type (e.g. volume, vpc)"
              value={form.resourceType}
              onChange={(e) => setForm({ ...form, resourceType: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <select
              value={form.provider}
              onChange={(e) => setForm({ ...form, provider: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="docker">docker</option>
              <option value="kubernetes">kubernetes</option>
              <option value="terraform">terraform</option>
              <option value="aws">aws</option>
              <option value="helm">helm</option>
              <option value="argocd">argocd</option>
            </select>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="active">active</option>
              <option value="planned">planned</option>
              <option value="provisioning">provisioning</option>
              <option value="degraded">degraded</option>
            </select>
            <input
              type="text"
              placeholder="Region (e.g. local, us-east-1)"
              value={form.region}
              onChange={(e) => setForm({ ...form, region: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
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
              {submitting ? "Saving..." : "Save Resource"}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard
          title="Terraform IaC"
          value={terraform.configFilesCount ?? 0}
          subtitle={`${terraform.stateFilesCount ?? 0} state files · Phase ${terraform.phase ?? 9}`}
          icon={FileCode2}
          badge={<StatusBadge status={terraform.status} />}
        />
        <MetricCard
          title="AWS Cloud"
          value={aws.region || "Unconfigured"}
          subtitle={
            aws.credentialsPresent
              ? "Credentials detected (provisioning paused)"
              : "No AWS credentials configured"
          }
          icon={Cloud}
          badge={<StatusBadge status={aws.status} />}
        />
        <MetricCard
          title="Argo CD GitOps"
          value={argocd.serverUrl ? "Configured" : "Pending"}
          subtitle={`Target Phase ${argocd.phase ?? 10}`}
          icon={GitFork}
          badge={<StatusBadge status={argocd.status} />}
        />
      </div>

      {resources.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No Infrastructure Resources Tracked"
          badge={<StatusBadge status={aws.status} />}
          description="No infrastructure resource records are stored in PostgreSQL yet, and no AWS cloud resources have been provisioned."
        />
      ) : (
        <div className="card-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Environment</th>
                  <th className="px-4 py-3">Region</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                {resources.map((resItem) => (
                  <tr
                    key={resItem.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {resItem.resourceName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {resItem.resourceType}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {resItem.provider}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {resItem.environment}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {resItem.region || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={resItem.status} />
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
