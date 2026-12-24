CREATE TABLE IF NOT EXISTS tax_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES accounting_periods(id) ON DELETE CASCADE,
  tax_regime TEXT NOT NULL CHECK (tax_regime IN ('PPH_FINAL_UMKM', 'PPN_PKP')),
  taxpayer_type TEXT NOT NULL CHECK (taxpayer_type IN ('ORANG_PRIBADI', 'BADAN')),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'FINALIZED')),
  period_gross_turnover NUMERIC(18, 2) NOT NULL DEFAULT 0,
  cumulative_annual_turnover NUMERIC(18, 2) NOT NULL DEFAULT 0,
  exempt_turnover NUMERIC(18, 2) NOT NULL DEFAULT 0,
  taxable_base NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(8, 6) NOT NULL DEFAULT 0,
  ppn_masukan NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ppn_keluaran NUMERIC(18, 2) NOT NULL DEFAULT 0,
  net_tax_payable NUMERIC(18, 2) NOT NULL DEFAULT 0,
  calculation_notes TEXT NOT NULL DEFAULT '',
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  approval_request_id UUID REFERENCES approval_requests(id) ON DELETE SET NULL,
  finalized_at TIMESTAMPTZ,
  finalized_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_id, period_id)
);

CREATE INDEX IF NOT EXISTS idx_tax_summaries_entity_period
  ON tax_summaries (entity_id, period_id);

CREATE INDEX IF NOT EXISTS idx_tax_summaries_approval
  ON tax_summaries (approval_request_id)
  WHERE approval_request_id IS NOT NULL;
