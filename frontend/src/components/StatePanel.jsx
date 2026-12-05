import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";

export function LoadingState({ label = "Loading live telemetry..." }) {
  return (
    <div
      className="card-surface flex flex-col items-center justify-center gap-3 p-10 text-center"
      role="status"
      aria-live="polite"
    >
      <RefreshCw className="h-6 w-6 animate-spin text-ocean-500" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
        {label}
      </p>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div
      className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6 text-rose-700 dark:text-rose-300"
      role="alert"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
          <div>
            <h3 className="text-sm font-semibold">Backend request failed</h3>
            <p className="mt-1 text-sm opacity-90">
              {error?.message || "Could not connect to the CloudOps API."}
            </p>
            {error?.code && (
              <p className="mt-1 font-mono text-xs opacity-75">
                Code: {error.code}
                {error.status ? ` (HTTP ${error.status})` : ""}
              </p>
            )}
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium transition hover:bg-rose-500/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ icon = Inbox, title, description, badge }) {
  const IconComponent = icon;
  return (
    <div className="card-surface flex flex-col items-center justify-center p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-midnight-800 dark:text-slate-400">
        <IconComponent className="h-6 w-6" />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {title}
        </h3>
        {badge}
      </div>
      <p className="mt-1.5 max-w-lg text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}
