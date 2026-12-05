CREATE TABLE IF NOT EXISTS pipeline_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID REFERENCES services (id) ON DELETE SET NULL,
  pipeline_name VARCHAR(80) NOT NULL,
  branch VARCHAR(80) NOT NULL DEFAULT 'main',
  commit_sha VARCHAR(40) NOT NULL,
  trigger_type VARCHAR(32) NOT NULL DEFAULT 'manual' CHECK (trigger_type IN ('push', 'pull_request', 'manual', 'schedule')),
  status VARCHAR(32) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'in_progress', 'succeeded', 'failed', 'cancelled')),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_runs_status_created ON pipeline_runs (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pipeline_runs_service_id ON pipeline_runs (service_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_runs_branch ON pipeline_runs (branch);
