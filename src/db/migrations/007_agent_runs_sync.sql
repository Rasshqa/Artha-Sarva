-- Extend agent_runs with model telemetry, graceful fallback tracking, and post-HITL sync metadata (#19)
ALTER TABLE agent_runs
  ADD COLUMN IF NOT EXISTS model_id TEXT,
  ADD COLUMN IF NOT EXISTS fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS fallback_reason TEXT,
  ADD COLUMN IF NOT EXISTS hitl_outcome_summary TEXT,
  ADD COLUMN IF NOT EXISTS hitl_synced_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_agent_runs_pending_approvals
  ON agent_runs USING GIN (pending_approval_ids)
  WHERE status = 'AWAITING_APPROVAL';
