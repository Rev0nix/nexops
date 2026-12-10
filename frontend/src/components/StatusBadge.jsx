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
  available: { label: "Available", tone: "positive" },
  up: { label: "Up", tone: "positive" },
  active: { label: "Active", tone: "positive" },
  running: { label: "Running", tone: "positive" },
  healthy: { label: "Healthy", tone: "positive" },
  synced: { label: "Synced", tone: "positive" },
  succeeded: { label: "Succeeded", tone: "positive" },
  success: { label: "Success", tone: "positive" },
  completed: { label: "Completed", tone: "positive" },
  configured: { label: "Configured", tone: "info" },
  planned: { label: "Planned", tone: "info" },
  checking: { label: "Checking", tone: "info" },
  in_progress: { label: "In Progress", tone: "info" },
  progressing: { label: "Progressing", tone: "info" },
  provisioning: { label: "Provisioning", tone: "info" },
  pending: { label: "Pending", tone: "neutral" },
  queued: { label: "Queued", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
  suspended: { label: "Suspended", tone: "neutral" },
  degraded: { label: "Degraded", tone: "warning" },
  outofsync: { label: "OutOfSync", tone: "warning" },
  missing: { label: "Missing", tone: "warning" },
  rolled_back: { label: "Rolled Back", tone: "warning" },
  not_ready: { label: "Not Ready", tone: "warning" },
  not_configured: { label: "Not Configured", tone: "neutral" },
  not_initialized: { label: "Not Initialized", tone: "neutral" },
  not_generated: { label: "Not Generated", tone: "neutral" },
  not_connected: { label: "Not Connected", tone: "warning" },
  unavailable: { label: "Unavailable", tone: "warning" },
  disabled: { label: "Disabled", tone: "neutral" },
  inactive: { label: "Inactive", tone: "neutral" },
  exited: { label: "Exited", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  destroyed: { label: "Destroyed", tone: "neutral" },
  disconnected: { label: "Disconnected", tone: "danger" },
  failed: { label: "Failed", tone: "danger" },
  failure: { label: "Failed", tone: "danger" },
  timed_out: { label: "Timed Out", tone: "danger" },
  action_required: { label: "Action Required", tone: "warning" },
  unhealthy: { label: "Unhealthy", tone: "danger" },
  error: { label: "Error", tone: "danger" },
  down: { label: "Down", tone: "danger" },
  firing: { label: "Firing", tone: "danger" },
  critical: { label: "Critical", tone: "danger" },
  warning: { label: "Warning", tone: "warning" },
  info: { label: "Info", tone: "info" },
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
