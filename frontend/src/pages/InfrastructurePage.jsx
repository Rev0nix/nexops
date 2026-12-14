import { useState } from "react";
import {
  AlertCircle,
  Boxes,
  Cloud,
  DollarSign,
  FileCode2,
  Layers,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck
} from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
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
  const modules = terraform.modules || [];
  const localstack = data.localstack || {};
  const aws = data.aws || {};
  const planSummary = terraform.planSummary || { status: "not_generated", resources: [] };
  const resources = data.resources || [];
  const planCounts = planSummary.counts || null;
  const localstackServices = Object.keys(localstack.services || {});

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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Infrastructure & Cloud
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Modular Terraform IaC, LocalStack Community plan summaries, AWS guardrails, and
            tracked inventory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {terraform.version && (
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300">
              Terraform v{terraform.version}
            </span>
          )}
          <StatusBadge status="info" label={`Env: ${data.environment || "development"}`} />
          <button
            type="button"
            onClick={reload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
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

      {/* Top Status Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard
          title="Terraform IaC"
          value={
            terraform.version
              ? `v${terraform.version}`
              : `${terraform.configFilesCount ?? 0} .tf files`
          }
          subtitle={`${modules.filter((m) => m.present).length}/${modules.length || 5} modules · ${terraform.configFilesCount ?? 0} configs · ${terraform.stateFilesCount ?? 0} state files`}
          icon={FileCode2}
          badge={<StatusBadge status={terraform.status} />}
        />
        <MetricCard
          title="LocalStack Community"
          value={
            localstack.connected
              ? `v${localstack.version || "4.4"}`
              : localstack.status === "not_configured"
                ? "Unconfigured"
                : "Unavailable"
          }
          subtitle={
            localstack.connected
              ? `${localstackServices.length} active services (ECR unsupported)`
              : localstack.reason || "LocalStack Community emulator"
          }
          icon={Server}
          badge={<StatusBadge status={localstack.status || "not_configured"} />}
        />
        <MetricCard
          title="AWS Cloud"
          value="Not Provisioned"
          subtitle={
            aws.stsCheckEnabled
              ? "STS enabled (awaiting approval)"
              : "Provisioning & STS disabled (Phase 9 guardrail)"
          }
          icon={Cloud}
          badge={<StatusBadge status={aws.status || "not_configured"} label="Not Provisioned" />}
        />
      </div>

      {/* Terraform Module Cards */}
      <section className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Terraform Modules
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            terraform/modules/ · AWS provider ~&gt; 5.0
          </span>
        </div>
        {modules.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Terraform Modules Not Detected"
            badge={<StatusBadge status={terraform.status} />}
            description={
              terraform.message ||
              "Mount or inspect the repository terraform/ directory to view module inventory."
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {modules.map((mod) => (
              <div key={mod.name} className="card-surface flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {mod.name}
                    </span>
                    <StatusBadge status={mod.status} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{mod.note}</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[11px] text-slate-500 dark:border-midnight-800 dark:text-slate-400">
                  <span>{mod.tfFilesCount} .tf files</span>
                  <span className="font-mono">
                    {mod.localstackSupported ? "LocalStack: Yes" : "LocalStack: Unsupported"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ECR Limitation + Cost Guardrails */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>LocalStack Community ECR Limitation</span>
          </div>
          <p className="mt-1.5 text-xs opacity-90">
            LocalStack Community does not support Amazon ECR. The{" "}
            <span className="font-mono">ecr</span> module is validated offline in{" "}
            <span className="font-mono">terraform/environments/dev</span> (
            <span className="font-mono">terraform validate</span> + Trivy IaC scan) and
            intentionally excluded from <span className="font-mono">terraform/environments/localstack</span>.
          </p>
        </section>

        <section className="card-surface p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <DollarSign className="h-4 w-4 text-emerald-500" />
              <span>AWS Cost Guardrails</span>
            </div>
            <StatusBadge status="ok" label="$0 Local Planning" />
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            NAT Gateway is disabled by default (<span className="font-mono">enable_nat_gateway = false</span>)
            and <span className="font-mono">terraform apply</span> is never run in Phase 9. Indicative
            regional AWS estimates and assumptions are documented in{" "}
            <span className="font-mono">docs/terraform-aws.md</span>.
          </p>
        </section>
      </div>

      {/* Sanitized LocalStack Plan Summary */}
      <section className="card-surface p-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Sanitized LocalStack Plan Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Non-sensitive plan counts and resource addresses only (no raw tfstate or secrets).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {planSummary.generatedAt && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Planned: {formatTimestamp(planSummary.generatedAt)}
              </span>
            )}
            <StatusBadge status={planSummary.status || "not_generated"} />
          </div>
        </div>

        {!planCounts || planSummary.status !== "available" ? (
          <EmptyState
            icon={Boxes}
            title={
              planSummary.status === "unavailable"
                ? "Plan Summary Unavailable"
                : "No LocalStack Plan Generated Yet"
            }
            badge={<StatusBadge status={planSummary.status || "not_generated"} />}
            description={
              planSummary.reason ||
              "Run ./scripts/localstack-start.sh and ./scripts/terraform-localstack-plan.sh to generate a sanitized plan summary."
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-midnight-700">
                <span className="text-xs text-slate-500 dark:text-slate-400">To Add</span>
                <p className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                  +{planCounts.add}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-midnight-700">
                <span className="text-xs text-slate-500 dark:text-slate-400">To Change</span>
                <p className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
                  ~{planCounts.change}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-midnight-700">
                <span className="text-xs text-slate-500 dark:text-slate-400">To Destroy</span>
                <p className="mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400">
                  -{planCounts.destroy}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-midnight-700">
                <span className="text-xs text-slate-500 dark:text-slate-400">Skipped Modules</span>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {(planSummary.skippedModules || []).join(", ") || "None"}
                </p>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-midnight-700 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Resource Address</th>
                    <th className="py-2 pr-3 font-medium">Module</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-midnight-800">
                  {(planSummary.resources || []).map((item) => (
                    <tr key={item.address}>
                      <td className="py-2 pr-3 font-mono text-slate-800 dark:text-slate-200">
                        {item.address}
                      </td>
                      <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">{item.module}</td>
                      <td className="py-2 pr-3 font-mono text-slate-600 dark:text-slate-300">
                        {item.type}
                      </td>
                      <td className="py-2">
                        <StatusBadge status="planned" label={item.actions.join(", ")} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* PostgreSQL Tracked Inventory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Tracked Infrastructure Inventory (PostgreSQL)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {resources.length} tracked records
          </span>
        </div>

        {resources.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No Infrastructure Resources Tracked"
            badge={<StatusBadge status={aws.status} label="Not Provisioned" />}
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
      </section>
    </div>
  );
}
