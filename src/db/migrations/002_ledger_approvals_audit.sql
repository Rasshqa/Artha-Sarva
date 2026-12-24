CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES accounting_periods(id) ON DELETE CASCADE,
  entry_number TEXT NOT NULL CHECK (length(trim(entry_number)) > 0),
  entry_date DATE NOT NULL,
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'POSTED', 'REJECTED')),
  source_type TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source_type IN ('MANUAL', 'AGENT', 'CORRECTION', 'SEED')),
  source_document_id UUID,
  reverses_entry_id UUID REFERENCES journal_entries(id) ON DELETE SET NULL,
  rationale TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT 'Akuntan',
  posted_at TIMESTAMPTZ,
  posted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_id, entry_number)
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_entity_status
  ON journal_entries (entity_id, status, entry_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_journal_entries_reverses
  ON journal_entries (reverses_entry_id)
  WHERE reverses_entry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL CHECK (line_no >= 1),
  debit NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo TEXT NOT NULL DEFAULT '',
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry
  ON journal_lines (journal_entry_id, line_no ASC);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entity_account
  ON journal_lines (entity_id, account_id);

CREATE TABLE IF NOT EXISTS approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (
    request_type IN ('POST_JOURNAL', 'CORRECTION_JOURNAL', 'CLOSE_PERIOD', 'FINALIZE_TAX_SUMMARY')
  ),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'APPROVED', 'EDITED_AND_APPROVED', 'REJECTED')
  ),
  target_journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE CASCADE,
  target_period_id UUID REFERENCES accounting_periods(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL DEFAULT 'Akuntan',
  rationale TEXT NOT NULL DEFAULT '',
  evidence_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  before_state JSONB,
  proposed_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_state JSONB,
  decision_by TEXT,
  decision_reason TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_entity_status
  ON approval_requests (entity_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  actor TEXT NOT NULL CHECK (length(trim(actor)) > 0),
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  target_type TEXT NOT NULL CHECK (length(trim(target_type)) > 0),
  target_id UUID,
  rationale TEXT NOT NULL DEFAULT '',
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_created
  ON audit_logs (entity_id, created_at DESC);

-- Helper: allow cascade cleanup when an entire Entitas is removed or during Reset Data Demo
CREATE OR REPLACE FUNCTION is_demo_reset_or_entity_cascade(p_entity_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  IF current_setting('app.allow_demo_reset', true) = 'true' THEN
    RETURN TRUE;
  END IF;
  IF p_entity_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM entities WHERE id = p_entity_id) THEN
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Enforce Buku Besar immutability, double-entry balance, and open Periode Akuntansi on journal_entries
CREATE OR REPLACE FUNCTION enforce_journal_entry_invariants()
RETURNS TRIGGER AS $$
DECLARE
  v_period accounting_periods%ROWTYPE;
  v_line_count INTEGER;
  v_total_debit NUMERIC(18, 2);
  v_total_credit NUMERIC(18, 2);
  v_reverses_status TEXT;
  v_reverses_entity UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'POSTED' AND NOT is_demo_reset_or_entity_cascade(OLD.entity_id) THEN
      RAISE EXCEPTION 'Jurnal Terposting bersifat permanen dan tidak dapat dihapus; gunakan Jurnal Koreksi';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'POSTED' THEN
      RAISE EXCEPTION 'Jurnal Terposting bersifat permanen dan tidak dapat diubah; gunakan Jurnal Koreksi';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.status = 'POSTED' THEN
    RAISE EXCEPTION 'Draf Jurnal harus memiliki baris seimbang dan melalui Gerbang Persetujuan sebelum diposting';
  END IF;

  IF NEW.reverses_entry_id IS NOT NULL THEN
    SELECT status, entity_id INTO v_reverses_status, v_reverses_entity
    FROM journal_entries
    WHERE id = NEW.reverses_entry_id;

    IF NOT FOUND OR v_reverses_entity <> NEW.entity_id OR v_reverses_status <> 'POSTED' THEN
      RAISE EXCEPTION 'Jurnal Koreksi hanya dapat merujuk Jurnal Terposting pada Entitas yang sama';
    END IF;
  END IF;

  IF NEW.status = 'POSTED' THEN
    SELECT * INTO v_period
    FROM accounting_periods
    WHERE id = NEW.period_id AND entity_id = NEW.entity_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Periode Akuntansi tidak ditemukan untuk Entitas ini';
    END IF;

    IF v_period.status <> 'TERBUKA' THEN
      RAISE EXCEPTION 'Periode Akuntansi sudah Tutup Buku; posting Jurnal Terposting ditolak';
    END IF;

    IF NEW.entry_date < v_period.start_date OR NEW.entry_date > v_period.end_date THEN
      RAISE EXCEPTION 'Tanggal jurnal berada di luar rentang Periode Akuntansi yang dipilih';
    END IF;

    SELECT
      COUNT(*),
      COALESCE(SUM(debit), 0),
      COALESCE(SUM(credit), 0)
    INTO v_line_count, v_total_debit, v_total_credit
    FROM journal_lines
    WHERE journal_entry_id = NEW.id;

    IF v_line_count < 2 THEN
      RAISE EXCEPTION 'Jurnal Terposting wajib memiliki minimal 2 baris (Debit dan Kredit)';
    END IF;

    IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
      RAISE EXCEPTION 'Jurnal tidak seimbang (Debit % <> Kredit %); posting ke Buku Besar ditolak', v_total_debit, v_total_credit;
    END IF;

    IF NEW.posted_at IS NULL THEN
      NEW.posted_at := now();
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_entries_invariants ON journal_entries;
CREATE TRIGGER trg_journal_entries_invariants
BEFORE INSERT OR UPDATE OR DELETE ON journal_entries
FOR EACH ROW
EXECUTE FUNCTION enforce_journal_entry_invariants();

-- Enforce immutability of journal_lines belonging to POSTED journal_entries & cross-entity account isolation
CREATE OR REPLACE FUNCTION enforce_journal_line_invariants()
RETURNS TRIGGER AS $$
DECLARE
  v_entry_status TEXT;
  v_entry_entity UUID;
  v_account_entity UUID;
  v_target_entry_id UUID;
  v_target_entity_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_target_entry_id := OLD.journal_entry_id;
    v_target_entity_id := OLD.entity_id;
  ELSE
    v_target_entry_id := NEW.journal_entry_id;
    v_target_entity_id := NEW.entity_id;
  END IF;

  SELECT status, entity_id INTO v_entry_status, v_entry_entity
  FROM journal_entries
  WHERE id = v_target_entry_id;

  IF TG_OP = 'DELETE' THEN
    IF v_entry_status = 'POSTED' AND NOT is_demo_reset_or_entity_cascade(v_target_entity_id) THEN
      RAISE EXCEPTION 'Baris Jurnal Terposting tidak dapat dihapus; gunakan Jurnal Koreksi';
    END IF;
    RETURN OLD;
  END IF;

  IF v_entry_status = 'POSTED' THEN
    RAISE EXCEPTION 'Baris Jurnal Terposting tidak dapat ditambah atau diubah; gunakan Jurnal Koreksi';
  END IF;

  IF v_entry_entity <> NEW.entity_id THEN
    RAISE EXCEPTION 'Baris jurnal harus merujuk Entitas yang sama dengan induk jurnalnya';
  END IF;

  SELECT entity_id INTO v_account_entity
  FROM chart_of_accounts
  WHERE id = NEW.account_id;

  IF NOT FOUND OR v_account_entity <> NEW.entity_id THEN
    RAISE EXCEPTION 'Akun Daftar Akun tidak cocok dengan Entitas jurnal';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_journal_lines_invariants ON journal_lines;
CREATE TRIGGER trg_journal_lines_invariants
BEFORE INSERT OR UPDATE OR DELETE ON journal_lines
FOR EACH ROW
EXECUTE FUNCTION enforce_journal_line_invariants();

-- Enforce append-only Jejak Audit (no UPDATE or DELETE)
CREATE OR REPLACE FUNCTION enforce_audit_logs_immutable()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Jejak Audit bersifat permanen dan tidak dapat diubah';
  END IF;
  IF TG_OP = 'DELETE' AND NOT is_demo_reset_or_entity_cascade(OLD.entity_id) THEN
    RAISE EXCEPTION 'Jejak Audit bersifat permanen dan tidak dapat dihapus';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION enforce_audit_logs_immutable();
