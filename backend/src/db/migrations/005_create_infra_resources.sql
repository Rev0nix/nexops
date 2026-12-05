CREATE TABLE IF NOT EXISTS infra_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_name VARCHAR(128) NOT NULL,
  resource_type VARCHAR(64) NOT NULL,
  provider VARCHAR(32) NOT NULL CHECK (provider IN ('docker', 'kubernetes', 'terraform', 'aws', 'helm', 'argocd')),
  environment VARCHAR(32) NOT NULL DEFAULT 'development' CHECK (environment IN ('development', 'staging', 'production')),
  status VARCHAR(32) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'provisioning', 'active', 'degraded', 'destroyed')),
  region VARCHAR(64),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_infra_provider_name_env UNIQUE (provider, resource_name, environment)
);

CREATE INDEX IF NOT EXISTS idx_infra_resources_provider_status ON infra_resources (provider, status);
CREATE INDEX IF NOT EXISTS idx_infra_resources_created_at ON infra_resources (created_at DESC);
