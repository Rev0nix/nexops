CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(64) NOT NULL,
  environment VARCHAR(32) NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  owner VARCHAR(64) NOT NULL DEFAULT 'platform-team',
  repository_url TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'degraded', 'inactive')),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_services_name_environment UNIQUE (name, environment)
);

CREATE INDEX IF NOT EXISTS idx_services_environment ON services (environment);
CREATE INDEX IF NOT EXISTS idx_services_status ON services (status);
CREATE INDEX IF NOT EXISTS idx_services_created_at ON services (created_at DESC);
