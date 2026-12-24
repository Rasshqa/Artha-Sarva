CREATE TABLE IF NOT EXISTS agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  trigger_mode TEXT NOT NULL CHECK (trigger_mode IN ('WORKFLOW', 'COMMAND_BAR')),
  instruction TEXT NOT NULL CHECK (length(trim(instruction)) > 0),
  adapter_mode TEXT NOT NULL CHECK (adapter_mode IN ('LIVE', 'STUB')),
  status TEXT NOT NULL DEFAULT 'RUNNING' CHECK (
    status IN ('RUNNING', 'AWAITING_APPROVAL', 'COMPLETED', 'FAILED')
  ),
  plan_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL DEFAULT '',
  pending_approval_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  actor TEXT NOT NULL DEFAULT 'Agen Pembukuan',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_entity_started
  ON agent_runs (entity_id, started_at DESC);

CREATE TABLE IF NOT EXISTS agent_tool_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  step_index INTEGER NOT NULL CHECK (step_index >= 1),
  tool_name TEXT NOT NULL CHECK (length(trim(tool_name)) > 0),
  tool_category TEXT NOT NULL CHECK (tool_category IN ('AUTONOMOUS', 'HITL_GATED')),
  args JSONB NOT NULL DEFAULT '{}'::jsonb,
  outcome JSONB,
  outcome_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'ERROR')),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_tool_calls_run_step
  ON agent_tool_calls (run_id, step_index ASC);

CREATE INDEX IF NOT EXISTS idx_agent_tool_calls_entity_created
  ON agent_tool_calls (entity_id, created_at DESC);
