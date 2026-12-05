CREATE TABLE IF NOT EXISTS deployments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES services (id) ON DELETE RESTRICT,
  environment VARCHAR(32) NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  image_tag VARCHAR(128) NOT NULL,
  commit_sha VARCHAR(40),
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'succeeded', 'failed', 'rolled_back')),
  triggered_by VARCHAR(64) NOT NULL DEFAULT 'api',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deployments_service_created ON deployments (service_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deployments_env_status ON deployments (environment, status);
CREATE INDEX IF NOT EXISTS idx_deployments_created_at ON deployments (created_at DESC);
