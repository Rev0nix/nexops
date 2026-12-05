import { Cloud, FileCode2, GitFork, ShieldCheck } from "lucide-react";
import { api } from "../api/endpoints.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

export function InfrastructurePage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getInfrastructure(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Inspecting infrastructure state..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const terraform = data.terraform || {};
  const aws = data.aws || {};
  const argocd = data.argocd || {};
  const resources = data.resources || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Infrastructure & Cloud
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Terraform modules, optional AWS environment status, and Argo CD GitOps state.
          </p>
        </div>
        <StatusBadge status="info" label={`Env: ${data.environment || "development"}`} />
      </div>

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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Terraform Status
            </h2>
            <StatusBadge status={terraform.status} />
          </div>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {terraform.message}
          </p>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              AWS Provisioning Guardrail
            </h2>
            <StatusBadge status={aws.status} />
          </div>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {aws.message}
          </p>
        </div>
      </div>

      {resources.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No Cloud Resources Provisioned"
          badge={<StatusBadge status={aws.status} />}
          description="Infrastructure inventory is empty because Terraform AWS provisioning (Phase 9) has not been executed and no cloud resources have been created."
        />
      ) : null}
    </div>
  );
}
