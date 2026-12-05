import { useState } from "react";
import {
  Activity,
  Box,
  Clock,
  Cloud,
  Database,
  GitBranch,
  Layers,
  Plus,
  Rocket
} from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp, formatUptime } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

export function OverviewPage() {
  const { triggerRefresh } = useApiStatus();
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getOverview(opts),
    []
  );
  const { data: servicesData } = useApiResource(
    (opts) => api.getServices(opts),
    []
  );

  const [showServiceForm, setShowServiceForm] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    name: "",
    environment: "development",
    owner: "platform-team",
    repositoryUrl: ""
  });
  const [showDeployForm, setShowDeployForm] = useState(false);
  const [deployForm, setDeployForm] = useState({
    serviceName: "",
    environment: "development",
    imageTag: "v0.3.0",
    status: "succeeded",
    triggeredBy: "Rev0nix"
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  if (loading && !data) return <LoadingState label="Loading platform overview..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const integrations = Object.entries(data.integrations || {});
  const counts = data.counts || {};
  const recentDeployments = data.recentDeployments || [];
  const recentActivity = data.recentActivity || [];
  const services = servicesData?.items || [];

  async function handleCreateService(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createService({
        name: serviceForm.name,
        environment: serviceForm.environment,
        owner: serviceForm.owner,
        ...(serviceForm.repositoryUrl ? { repositoryUrl: serviceForm.repositoryUrl } : {})
      });
      setServiceForm({
        name: "",
        environment: "development",
        owner: "platform-team",
        repositoryUrl: ""
      });
      setShowServiceForm(false);
      triggerRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateDeployment(e) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await api.createDeployment({
        serviceName: deployForm.serviceName,
        environment: deployForm.environment,
        imageTag: deployForm.imageTag,
        status: deployForm.status,
        triggeredBy: deployForm.triggeredBy
      });
      setShowDeployForm(false);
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
            Platform Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live API telemetry, PostgreSQL state, and integration health across CloudOps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            status={data.storage?.status}
            label={`PostgreSQL: ${data.storage?.connected ? "Connected" : "Offline"}`}
          />
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowServiceForm((v) => !v);
              setShowDeployForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ocean-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-ocean-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Service
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowDeployForm((v) => !v);
              setShowServiceForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
          >
            <Rocket className="h-3.5 w-3.5" />
            Record Deployment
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

      {showServiceForm && (
        <form onSubmit={handleCreateService} className="card-surface space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Register Service in PostgreSQL
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              placeholder="service-name (e.g. cloudops-api)"
              value={serviceForm.name}
              onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <select
              value={serviceForm.environment}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, environment: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="development">development</option>
              <option value="staging">staging</option>
              <option value="production">production</option>
            </select>
            <input
              type="text"
              required
              placeholder="Owner (e.g. platform-team)"
              value={serviceForm.owner}
              onChange={(e) => setServiceForm({ ...serviceForm, owner: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <input
              type="url"
              placeholder="Repository URL (optional)"
              value={serviceForm.repositoryUrl}
              onChange={(e) =>
                setServiceForm({ ...serviceForm, repositoryUrl: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowServiceForm(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-ocean-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-ocean-700 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Service"}
            </button>
          </div>
        </form>
      )}

      {showDeployForm && (
        <form onSubmit={handleCreateDeployment} className="card-surface space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Record Deployment in PostgreSQL
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              list="registered-services-list"
              placeholder="Registered service name"
              value={deployForm.serviceName}
              onChange={(e) =>
                setDeployForm({ ...deployForm, serviceName: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <datalist id="registered-services-list">
              {services.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
            <select
              value={deployForm.environment}
              onChange={(e) =>
                setDeployForm({ ...deployForm, environment: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="development">development</option>
              <option value="staging">staging</option>
              <option value="production">production</option>
            </select>
            <input
              type="text"
              required
              placeholder="Image tag (e.g. v0.3.0)"
              value={deployForm.imageTag}
              onChange={(e) =>
                setDeployForm({ ...deployForm, imageTag: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
            <select
              value={deployForm.status}
              onChange={(e) => setDeployForm({ ...deployForm, status: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            >
              <option value="succeeded">succeeded</option>
              <option value="in_progress">in_progress</option>
              <option value="pending">pending</option>
              <option value="failed">failed</option>
              <option value="rolled_back">rolled_back</option>
            </select>
            <input
              type="text"
              required
              placeholder="Triggered by"
              value={deployForm.triggeredBy}
              onChange={(e) =>
                setDeployForm({ ...deployForm, triggeredBy: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-midnight-700 dark:bg-midnight-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDeployForm(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-ocean-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-ocean-700 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Deployment"}
            </button>
          </div>
        </form>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Registered Services"
          value={counts.services ?? 0}
          subtitle="Persisted in PostgreSQL"
          icon={Layers}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Deployment Records"
          value={counts.deployments ?? 0}
          subtitle="Tracked releases"
          icon={Rocket}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Pipeline Executions"
          value={counts.pipelineRuns ?? 0}
          subtitle="CI/CD execution history"
          icon={GitBranch}
          badge={<StatusBadge status={data.storage?.status} />}
        />
        <MetricCard
          title="Infra Resources"
          value={counts.infraResources ?? 0}
          subtitle="Tracked inventory"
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
              Real-time probe status for database, local runtime, and cloud adapters.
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
                {item.databaseName
                  ? `Database: ${item.databaseName}`
                  : `Target Phase: ${item.phase}`}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Deployments & Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card-surface p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
            Recent Deployments
          </h2>
          {recentDeployments.length === 0 ? (
            <EmptyState
              icon={Rocket}
              title="No Deployment Records Yet"
              description="Register a service and record a deployment to see persisted release history here."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-midnight-700">
              {recentDeployments.map((dep) => (
                <div
                  key={dep.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-white">
                      {dep.serviceName}{" "}
                      <span className="font-mono text-xs text-ocean-600 dark:text-ocean-400">
                        {dep.imageTag}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {dep.environment} · by {dep.triggeredBy}
                    </p>
                  </div>
                  <StatusBadge status={dep.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card-surface p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
            Recent Activity
          </h2>
          {recentActivity.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No Activity Events Yet"
              description="Service registrations, deployments, and pipeline runs automatically record audit events in PostgreSQL."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-midnight-700">
              {recentActivity.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-white">
                      {ev.title}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {ev.message}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatTimestamp(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
