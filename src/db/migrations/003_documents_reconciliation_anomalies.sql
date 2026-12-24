CREATE TABLE IF NOT EXISTS source_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('RECEIPT', 'INVOICE', 'TRANSFER_PROOF', 'BANK_STATEMENT', 'OTHER')
  ),
  file_name TEXT NOT NULL CHECK (length(trim(file_name)) > 0),
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_size_bytes INTEGER NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  storage_path TEXT NOT NULL,
  storage_backend TEXT NOT NULL DEFAULT 'LOCAL' CHECK (storage_backend IN ('SUPABASE', 'LOCAL')),
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPLOADED' CHECK (
    status IN ('UPLOADED', 'EXTRACTED', 'PARSED', 'ERROR')
  ),
  extracted_data JSONB,
  confidence_score NUMERIC(4, 3),
  is_synthetic_sample BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT NOT NULL DEFAULT 'Akuntan',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_source_documents_entity_created
  ON source_documents (entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_source_documents_entity_hash
  ON source_documents (entity_id, content_hash);

CREATE TABLE IF NOT EXISTS bank_mutations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  source_document_id UUID REFERENCES source_documents(id) ON DELETE SET NULL,
  bank_name TEXT NOT NULL DEFAULT 'BCA',
  mutation_date DATE NOT NULL,
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  reference_no TEXT NOT NULL DEFAULT '',
  direction TEXT NOT NULL CHECK (direction IN ('CR', 'DB')),
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  balance_after NUMERIC(18, 2),
  reconciliation_status TEXT NOT NULL DEFAULT 'UNMATCHED' CHECK (
    reconciliation_status IN ('UNMATCHED', 'MATCHED', 'MISMATCHED')
  ),
  matched_journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE SET NULL,
  reconciliation_note TEXT NOT NULL DEFAULT '',
  raw_row JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bank_mutations_entity_date
  ON bank_mutations (entity_id, mutation_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS anomalies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  anomaly_class TEXT NOT NULL CHECK (
    anomaly_class IN (
      'DUPLICATE_DOCUMENT_OR_TX',
      'BANK_MUTATION_MISMATCH',
      'UNBALANCED_JOURNAL_OR_LEDGER',
      'UNUSUAL_TRANSACTION',
      'MISCLASSIFICATION_OR_TAX_RISK'
    )
  ),
  severity TEXT NOT NULL CHECK (severity IN ('KRITIS', 'PERINGATAN', 'INFO')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'CORRECTION_PROPOSED', 'RESOLVED', 'DISMISSED')
  ),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  dedupe_key TEXT NOT NULL,
  related_document_id UUID REFERENCES source_documents(id) ON DELETE SET NULL,
  related_journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE SET NULL,
  related_bank_mutation_id UUID REFERENCES bank_mutations(id) ON DELETE SET NULL,
  proposed_correction_approval_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  UNIQUE (entity_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_anomalies_entity_status
  ON anomalies (entity_id, status, detected_at DESC);
