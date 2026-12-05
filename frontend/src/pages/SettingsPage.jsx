import { Moon, Settings, Sun } from "lucide-react";
import { getApiBaseUrl } from "../api/client.js";
import { api } from "../api/endpoints.js";
import { formatUptime } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";
import { useApiStatus } from "../context/ApiStatusContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";

export function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { health, ready, status } = useApiStatus();
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getIntegrations(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Loading platform settings..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const integrations = Object.entries(data.integrations || {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Platform Settings & Diagnostics
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          API configuration, readiness diagnostics, and display preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card-surface space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-ocean-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              API Connection Diagnostics
            </h2>
          </div>
          <dl className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">API Base URL</dt>
              <dd className="truncate font-mono text-xs text-slate-900 dark:text-white">
                {getApiBaseUrl()}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Health Endpoint</dt>
              <dd>
                <StatusBadge status={status} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Readiness Mode</dt>
              <dd className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {ready?.mode || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Backend Uptime</dt>
              <dd className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {formatUptime(health?.uptimeSeconds)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="card-surface space-y-4 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Appearance
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Toggle between the dark-first midnight SRE theme and light mode.
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-100 dark:border-midnight-700 dark:bg-midnight-800 dark:text-slate-100 dark:hover:bg-midnight-700"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                Switch to Light Theme
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-ocean-600" />
                Switch to Dark Theme
              </>
            )}
          </button>
        </section>
      </div>

      <section className="card-surface p-5">
        <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
          Registered Integrations
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-midnight-700">
          {integrations.map(([key, item]) => (
            <div
              key={key}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {item.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.message}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
