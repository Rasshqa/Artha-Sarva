-- Persistent multi-turn Percakapan Agen threads and messages (#22)
CREATE TABLE IF NOT EXISTS agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  owner_scope TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Percakapan Baru',
  created_by TEXT NOT NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_conversations_entity_scope
  ON agent_conversations (entity_id, owner_scope, last_message_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  owner_scope TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('USER', 'ASSISTANT', 'SYSTEM')),
  content TEXT NOT NULL DEFAULT '',
  agent_run_id UUID REFERENCES agent_runs(id) ON DELETE SET NULL,
  attachment_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_calls_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  approval_request_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  context_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_messages_conversation_order
  ON agent_messages (conversation_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_agent_messages_entity_scope
  ON agent_messages (entity_id, owner_scope, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_agent_messages_agent_run_id
  ON agent_messages (agent_run_id)
  WHERE agent_run_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_agent_messages_approval_request_ids
  ON agent_messages USING GIN (approval_request_ids)
  WHERE jsonb_array_length(approval_request_ids) > 0;
