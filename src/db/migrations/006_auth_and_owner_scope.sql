-- Add owner_scope and last_active_at to entities for dual-mode auth & isolated Sesi Sandbox (ADR-0003)
ALTER TABLE entities
  ADD COLUMN IF NOT EXISTS owner_scope TEXT NOT NULL DEFAULT 'demo:legacy',
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_entities_owner_scope
  ON entities (owner_scope, is_demo_seed DESC, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_entities_sandbox_ttl
  ON entities (last_active_at)
  WHERE owner_scope LIKE 'demo:%';

-- Local Postgres-backed AuthAdapter tables (used in dev/CI and when Supabase Auth is unset)
CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (length(trim(email)) > 0),
  password_hash TEXT NOT NULL CHECK (length(password_hash) > 0),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
  role TEXT NOT NULL CHECK (role IN ('PEMILIK_UMKM', 'AKUNTAN_KJA')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_sessions_user_id ON app_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at ON app_sessions (expires_at);
