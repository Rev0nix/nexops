import { useState } from "react";
import { Activity } from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatTimestamp } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

const CATEGORIES = [
  { id: "all", label: "All Events" },
  { id: "service", label: "Services" },
  { id: "deployment", label: "Deployments" },
  { id: "pipeline", label: "Pipelines" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "system", label: "System" }
];

export function ActivityPage() {
  const [category, setCategory] = useState("all");
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getActivity({ category, ...opts }),
    [category]
  );

  if (loading && !data) return <LoadingState label="Loading activity feed..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const items = data.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Activity Log
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Persisted audit trail of services, deployments, pipelines, and infrastructure.
          </p>
        </div>
        <StatusBadge status={data.storage?.status} label="PostgreSQL: Connected" />
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Activity category filter">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              category === cat.id
                ? "bg-ocean-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-300 dark:hover:bg-midnight-800"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No Activity Events Recorded"
          description="No matching events exist in PostgreSQL yet. Register a service, record a deployment, or log a pipeline run to generate audit events."
        />
      ) : (
        <div className="card-surface divide-y divide-slate-200 dark:divide-midnight-700">
          {items.map((event) => (
            <div
              key={event.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={event.severity} />
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-midnight-800 dark:text-slate-300">
                    {event.category}
                  </span>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {event.title}
                  </p>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {event.message}
                </p>
                <p className="text-xs text-slate-400">Actor: {event.actor}</p>
              </div>
              <span className="shrink-0 text-xs text-slate-400">
                {formatTimestamp(event.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
