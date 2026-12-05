import { Box, Container, HardDrive, Layers } from "lucide-react";
import { api } from "../api/endpoints.js";
import { formatBytes } from "../api/formatters.js";
import { useApiResource } from "../api/useApiResource.js";
import { MetricCard } from "../components/MetricCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/StatePanel.jsx";
import { StatusBadge } from "../components/StatusBadge.jsx";

export function DockerPage() {
  const { data, loading, error, reload } = useApiResource(
    (opts) => api.getDocker(opts),
    []
  );

  if (loading && !data) return <LoadingState label="Querying Docker Engine..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const summary = data.summary || {};
  const containers = data.containers || [];
  const images = data.images || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Docker Runtime
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live containers, health probes, and local images from Docker Engine.
          </p>
        </div>
        <StatusBadge status={data.status} />
      </div>

      {!data.connected && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-300">
          <p className="font-semibold">Docker Engine Unavailable</p>
          <p className="mt-1 opacity-90">
            {data.reason || "Docker Engine socket is not accessible from the backend process."}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Engine Version"
          value={data.engine?.serverVersion || "—"}
          subtitle={data.engine?.operatingSystem || "Socket not connected"}
          icon={Box}
          badge={<StatusBadge status={data.status} />}
        />
        <MetricCard
          title="Total Containers"
          value={summary.totalContainers ?? 0}
          subtitle={`Stopped: ${summary.stoppedContainers ?? 0}`}
          icon={Container}
        />
        <MetricCard
          title="Running Containers"
          value={summary.runningContainers ?? 0}
          subtitle="Active processes"
          icon={Layers}
        />
        <MetricCard
          title="Local Images"
          value={summary.totalImages ?? 0}
          subtitle={data.engine?.architecture || "Host image cache"}
          icon={HardDrive}
        />
      </div>

      {/* Containers Table */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Containers ({containers.length})
        </h2>
        {containers.length === 0 ? (
          <EmptyState
            icon={Container}
            title="No Containers Observed"
            description={
              data.connected
                ? "Docker Engine is connected, and there are currently no containers on this host."
                : data.reason || "Connect the Docker Engine socket to inspect live containers."
            }
          />
        ) : (
          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Image</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Health</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                  {containers.map((container) => (
                    <tr
                      key={container.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {container.name || container.id}
                        </div>
                        <div className="font-mono text-xs text-slate-400">
                          {container.id}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {container.image}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={container.state} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={container.health} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {container.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Images Table */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Images ({images.length})
        </h2>
        {images.length === 0 ? (
          <EmptyState
            icon={HardDrive}
            title="No Images Observed"
            description={
              data.connected
                ? "No local Docker images found."
                : "Local Docker images will appear when Docker Engine is accessible."
            }
          />
        ) : (
          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-midnight-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-midnight-900 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Image ID</th>
                    <th className="px-4 py-3">Tags</th>
                    <th className="px-4 py-3 text-right">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-midnight-700/70">
                  {images.map((image) => (
                    <tr
                      key={image.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-midnight-900/50"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {image.id}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800 dark:text-slate-200">
                        {image.tags.join(", ")}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-600 dark:text-slate-300">
                        {formatBytes(image.sizeBytes)}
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
