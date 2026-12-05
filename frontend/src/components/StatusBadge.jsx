const TONE_CLASSES = {
  positive:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  info: "border-ocean-500/30 bg-ocean-500/10 text-ocean-600 dark:text-ocean-400",
  neutral:
    "border-slate-300 bg-slate-100 text-slate-600 dark:border-midnight-700 dark:bg-midnight-800 dark:text-slate-300"
};

const STATUS_MAP = {
  ok: { label: "Healthy", tone: "positive" },
  ready: { label: "Ready", tone: "positive" },
  connected: { label: "Connected", tone: "positive" },
  up: { label: "Up", tone: "positive" },
  running: { label: "Running", tone: "positive" },
  healthy: { label: "Healthy", tone: "positive" },
  completed: { label: "Completed", tone: "positive" },
  configured: { label: "Configured", tone: "info" },
  checking: { label: "Checking", tone: "info" },
  in_progress: { label: "In Progress", tone: "info" },
  not_configured: { label: "Not Configured", tone: "neutral" },
  not_initialized: { label: "Not Initialized", tone: "neutral" },
  not_connected: { label: "Not Connected", tone: "warning" },
  unavailable: { label: "Unavailable", tone: "warning" },
  disabled: { label: "Disabled", tone: "neutral" },
  exited: { label: "Exited", tone: "neutral" },
  disconnected: { label: "Disconnected", tone: "danger" },
  failed: { label: "Failed", tone: "danger" },
  unhealthy: { label: "Unhealthy", tone: "danger" },
  none: { label: "No Probe", tone: "neutral" }
};

export function StatusBadge({ status, label }) {
  const key = String(status || "unknown").toLowerCase();
  const config = STATUS_MAP[key] || {
    label: status || "Unknown",
    tone: "neutral"
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[config.tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label || config.label}
    </span>
  );
}
