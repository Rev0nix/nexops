CREATE TABLE IF NOT EXISTS pipeline_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_run_id UUID NOT NULL REFERENCES pipeline_runs (id) ON DELETE CASCADE,
  stage_name VARCHAR(64) NOT NULL,
  stage_order INTEGER NOT NULL CHECK (stage_order >= 1),
  status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'succeeded', 'failed', 'skipped')),
  duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pipeline_stage_order UNIQUE (pipeline_run_id, stage_order),
  CONSTRAINT uq_pipeline_stage_name UNIQUE (pipeline_run_id, stage_name)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_run_order ON pipeline_stages (pipeline_run_id, stage_order);
