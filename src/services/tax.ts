import { z } from "zod";
import { query, withTransaction } from "@/db/pool";
import { getRegulationCitationsByIds } from "@/lib/tax-regulations";
import { writeAuditLog } from "@/services/audit";
import { getApprovalRequest, LedgerError } from "@/services/ledger";
import { resolveEntityAndPeriod } from "@/services/reports";
import type {
  ApprovalEvidenceItem,
  ApprovalRequest,
  TaxRegime,
  TaxRegulationCitation,
  TaxSummary,
  TaxSummaryStatus,
  TaxpayerType,
} from "@/types/domain";

const ORANG_PRIBADI_EXEMPT_THRESHOLD = 500_000_000;
const UMKM_MAX_ANNUAL_TURNOVER = 4_800_000_000;
const PPH_FINAL_UMKM_RATE = 0.005;
const PPN_RATE = 0.11;

export const requestFinalizeTaxSummarySchema = z.object({
  periodId: z.string().uuid("Periode Akuntansi tidak valid").optional(),
  requestedBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  rationale: z.string().trim().max(600).optional().default(""),
});

export type RequestFinalizeTaxSummaryInput = z.input<
  typeof requestFinalizeTaxSummarySchema
>;

interface TaxSummaryRow {
  id: string;
  entity_id: string;
  period_id: string;
  period_label: string;
  tax_regime: TaxRegime;
  taxpayer_type: TaxpayerType;
  status: TaxSummaryStatus;
  period_gross_turnover: string | number;
  cumulative_annual_turnover: string | number;
  exempt_turnover: string | number;
  taxable_base: string | number;
  tax_rate: string | number;
  ppn_masukan: string | number;
  ppn_keluaran: string | number;
  net_tax_payable: string | number;
  calculation_notes: string;
  citations: TaxRegulationCitation[] | null;
  approval_request_id: string | null;
  finalized_at: Date | string | null;
  finalized_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function toIsoTimestamp(value: Date | string | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapTaxSummaryRow(row: TaxSummaryRow): TaxSummary {
  const netTaxPayable = roundMoney(Number(row.net_tax_payable));
  const ppnPosition =
    row.tax_regime === "PPN_PKP"
      ? netTaxPayable > 0
        ? "KURANG_BAYAR"
        : netTaxPayable < 0
          ? "LEBIH_BAYAR"
          : "NIHIL"
      : null;

  return {
    id: row.id,
    entityId: row.entity_id,
    periodId: row.period_id,
    periodLabel: row.period_label,
    taxRegime: row.tax_regime,
    taxpayerType: row.taxpayer_type,
    status: row.status,
    periodGrossTurnover: roundMoney(Number(row.period_gross_turnover)),
    cumulativeAnnualTurnover: roundMoney(Number(row.cumulative_annual_turnover)),
    exemptTurnover: roundMoney(Number(row.exempt_turnover)),
    taxableBase: roundMoney(Number(row.taxable_base)),
    taxRate: Number(row.tax_rate),
    ppnMasukan: roundMoney(Number(row.ppn_masukan)),
    ppnKeluaran: roundMoney(Number(row.ppn_keluaran)),
    netTaxPayable,
    ppnPosition,
    calculationNotes: row.calculation_notes,
    citations: Array.isArray(row.citations) ? row.citations : [],
    approvalRequestId: row.approval_request_id,
    finalizedAt: toIsoTimestamp(row.finalized_at),
    finalizedBy: row.finalized_by,
    createdAt: toIsoTimestamp(row.created_at) ?? "",
    updatedAt: toIsoTimestamp(row.updated_at) ?? "",
  };
}

function formatRupiahPlain(amount: number): string {
  return `Rp ${Math.round(Math.abs(amount)).toLocaleString("id-ID")}`;
}

export async function getTaxSummary(
  entityId: string,
  periodId: string,
): Promise<TaxSummary | null> {
  const res = await query<TaxSummaryRow>(
    `SELECT ts.*, ap.label AS period_label
     FROM tax_summaries ts
     INNER JOIN accounting_periods ap ON ap.id = ts.period_id
     WHERE ts.entity_id = $1 AND ts.period_id = $2`,
    [entityId, periodId],
  );
  if (res.rows.length === 0) return null;
  return mapTaxSummaryRow(res.rows[0]);
}

/**
 * Deterministically computes Ringkasan Pajak from POSTED Jurnal Terposting
 * for the selected Entitas & Periode Akuntansi, attaches verifiable citations
 * from the Indonesian regulation knowledge base, and persists the snapshot
 * (unless already FINALIZED).
 */
export async function calculatePreliminaryTax(
  entityId: string,
  periodId?: string,
): Promise<TaxSummary> {
  const { entity, period } = await resolveEntityAndPeriod(entityId, periodId);

  const existing = await getTaxSummary(entityId, period.id);
  if (existing && existing.status === "FINALIZED") {
    return existing;
  }

  const fiscalYear = period.startDate.slice(0, 4);
  const yearStart = `${fiscalYear}-01-01`;

  const [turnoverRes, ppnRes] = await Promise.all([
    query<{ prior_ytd: string | number; period_turnover: string | number }>(
      `SELECT
         COALESCE(SUM(CASE
           WHEN je.entry_date >= $2::date AND je.entry_date < $3::date
           THEN jl.credit - jl.debit ELSE 0 END), 0) AS prior_ytd,
         COALESCE(SUM(CASE
           WHEN je.period_id = $4
           THEN jl.credit - jl.debit ELSE 0 END), 0) AS period_turnover
       FROM journal_lines jl
       INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
       INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
       WHERE je.entity_id = $1
         AND je.status = 'POSTED'
         AND coa.category = 'PENDAPATAN'`,
      [entityId, yearStart, period.startDate, period.id],
    ),
    query<{ ppn_masukan: string | number; ppn_keluaran: string | number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN coa.code = '1140' THEN jl.debit - jl.credit ELSE 0 END), 0) AS ppn_masukan,
         COALESCE(SUM(CASE WHEN coa.code = '2120' THEN jl.credit - jl.debit ELSE 0 END), 0) AS ppn_keluaran
       FROM journal_lines jl
       INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
       INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
       WHERE je.entity_id = $1
         AND je.status = 'POSTED'
         AND je.period_id = $2
         AND coa.code IN ('1140', '2120')`,
      [entityId, period.id],
    ),
  ]);

  const priorYtdTurnover = Math.max(
    0,
    roundMoney(Number(turnoverRes.rows[0]?.prior_ytd ?? 0)),
  );
  const periodGrossTurnover = Math.max(
    0,
    roundMoney(Number(turnoverRes.rows[0]?.period_turnover ?? 0)),
  );
  const cumulativeAnnualTurnover = roundMoney(
    priorYtdTurnover + periodGrossTurnover,
  );

  let taxRegime: TaxRegime;
  let exemptTurnover = 0;
  let taxableBase = 0;
  let taxRate = 0;
  let ppnMasukan = 0;
  let ppnKeluaran = 0;
  let netTaxPayable = 0;
  let calculationNotes = "";
  let citations: TaxRegulationCitation[] = [];

  if (entity.taxStatus === "NON_PKP") {
    taxRegime = "PPH_FINAL_UMKM";
    taxRate = PPH_FINAL_UMKM_RATE;

    if (entity.taxpayerType === "ORANG_PRIBADI") {
      const remainingExemption = Math.max(
        0,
        roundMoney(ORANG_PRIBADI_EXEMPT_THRESHOLD - priorYtdTurnover),
      );
      exemptTurnover = roundMoney(
        Math.min(periodGrossTurnover, remainingExemption),
      );
      taxableBase = roundMoney(
        Math.max(0, periodGrossTurnover - exemptTurnover),
      );
      netTaxPayable = roundMoney(taxableBase * taxRate);

      if (cumulativeAnnualTurnover <= ORANG_PRIBADI_EXEMPT_THRESHOLD) {
        const remainingAfter = roundMoney(
          ORANG_PRIBADI_EXEMPT_THRESHOLD - cumulativeAnnualTurnover,
        );
        calculationNotes = `Wajib Pajak Orang Pribadi (Non-PKP): Omzet kumulatif tahun ${fiscalYear} sebesar ${formatRupiahPlain(cumulativeAnnualTurnover)} belum melampaui batas peredaran bruto tidak kena pajak Rp 500.000.000/tahun (sisa batas bebas pajak: ${formatRupiahPlain(remainingAfter)}). PPh Final UMKM 0,5% terutang Rp 0 sesuai PP 55/2022 Pasal 60 ayat (2) jo. UU HPP Pasal 7 ayat (2a).`;
      } else if (exemptTurnover > 0) {
        calculationNotes = `Wajib Pajak Orang Pribadi (Non-PKP): Omzet kumulatif tahun ${fiscalYear} (${formatRupiahPlain(cumulativeAnnualTurnover)}) melampaui batas Rp 500.000.000 pada periode ini. Bagian omzet sebesar ${formatRupiahPlain(exemptTurnover)} bebas pajak, sedangkan selisih di atas batas sebesar ${formatRupiahPlain(taxableBase)} dikenakan PPh Final UMKM 0,5% = ${formatRupiahPlain(netTaxPayable)}.`;
      } else {
        calculationNotes = `Wajib Pajak Orang Pribadi (Non-PKP): Batas bebas pajak Rp 500.000.000/tahun telah terlampaui sebelum periode ini (omzet kumulatif sebelumnya ${formatRupiahPlain(priorYtdTurnover)}). Seluruh omzet periode ini (${formatRupiahPlain(taxableBase)}) dikenakan PPh Final UMKM 0,5% = ${formatRupiahPlain(netTaxPayable)}.`;
      }
    } else {
      // BADAN: no Rp 500 juta exemption
      exemptTurnover = 0;
      taxableBase = periodGrossTurnover;
      netTaxPayable = roundMoney(taxableBase * taxRate);
      calculationNotes = `Wajib Pajak Badan (Non-PKP): Tidak memperoleh fasilitas batas tidak kena pajak Rp 500.000.000/tahun (khusus WP Orang Pribadi sesuai PP 55/2022 Pasal 60). Seluruh peredaran bruto periode ini (${formatRupiahPlain(taxableBase)}) dikenakan PPh Final UMKM 0,5% = ${formatRupiahPlain(netTaxPayable)}.`;
    }

    if (cumulativeAnnualTurnover > UMKM_MAX_ANNUAL_TURNOVER) {
      calculationNotes +=
        " PERHATIAN: Omzet kumulatif tahunan telah melampaui batas UMKM Rp 4.800.000.000/tahun (PP 55/2022 Pasal 56); wajib evaluasi pengukuhan PKP dan tarif PPh umum pada tahun pajak berikutnya.";
    }

    citations = getRegulationCitationsByIds([
      "PP-55-2022-PASAL-56",
      "PP-55-2022-PASAL-60",
      "PP-55-2022-PASAL-59",
      "SAK-EMKM-BAB-5",
    ]);
  } else {
    taxRegime = "PPN_PKP";
    taxRate = PPN_RATE;
    ppnMasukan = roundMoney(Number(ppnRes.rows[0]?.ppn_masukan ?? 0));
    ppnKeluaran = roundMoney(Number(ppnRes.rows[0]?.ppn_keluaran ?? 0));
    taxableBase = periodGrossTurnover;
    netTaxPayable = roundMoney(ppnKeluaran - ppnMasukan);

    if (netTaxPayable > 0) {
      calculationNotes = `Pengusaha Kena Pajak (PKP): PPN Keluaran (akun 2120) sebesar ${formatRupiahPlain(ppnKeluaran)} lebih besar dari PPN Masukan (akun 1140) sebesar ${formatRupiahPlain(ppnMasukan)}, sehingga terdapat PPN Kurang Bayar sebesar ${formatRupiahPlain(netTaxPayable)} untuk Masa Pajak ${period.label} sesuai UU PPN Pasal 9 jo. UU HPP.`;
    } else if (netTaxPayable < 0) {
      calculationNotes = `Pengusaha Kena Pajak (PKP): PPN Masukan (akun 1140) sebesar ${formatRupiahPlain(ppnMasukan)} melebihi PPN Keluaran (akun 2120) sebesar ${formatRupiahPlain(ppnKeluaran)}, sehingga terdapat PPN Lebih Bayar sebesar ${formatRupiahPlain(netTaxPayable)} yang dapat dikompensasikan ke Masa Pajak berikutnya sesuai UU PPN Pasal 9 ayat (4).`;
    } else {
      calculationNotes = `Pengusaha Kena Pajak (PKP): PPN Keluaran (${formatRupiahPlain(ppnKeluaran)}) sama dengan PPN Masukan (${formatRupiahPlain(ppnMasukan)}), sehingga posisi PPN Masa Pajak ${period.label} adalah Nihil (Rp 0).`;
    }

    citations = getRegulationCitationsByIds([
      "UU-HPP-PASAL-7-PPN",
      "UU-PPN-PASAL-9",
      "PMK-18-2021-PPN",
      "SAK-EMKM-BAB-3-4",
    ]);
  }

  const nextStatus: TaxSummaryStatus =
    existing?.status === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : "DRAFT";

  const upserted = await query<{ id: string }>(
    `INSERT INTO tax_summaries (
       entity_id, period_id, tax_regime, taxpayer_type, status,
       period_gross_turnover, cumulative_annual_turnover, exempt_turnover,
       taxable_base, tax_rate, ppn_masukan, ppn_keluaran, net_tax_payable,
       calculation_notes, citations, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, now())
     ON CONFLICT (entity_id, period_id)
     DO UPDATE SET
       tax_regime = EXCLUDED.tax_regime,
       taxpayer_type = EXCLUDED.taxpayer_type,
       period_gross_turnover = EXCLUDED.period_gross_turnover,
       cumulative_annual_turnover = EXCLUDED.cumulative_annual_turnover,
       exempt_turnover = EXCLUDED.exempt_turnover,
       taxable_base = EXCLUDED.taxable_base,
       tax_rate = EXCLUDED.tax_rate,
       ppn_masukan = EXCLUDED.ppn_masukan,
       ppn_keluaran = EXCLUDED.ppn_keluaran,
       net_tax_payable = EXCLUDED.net_tax_payable,
       calculation_notes = EXCLUDED.calculation_notes,
       citations = EXCLUDED.citations,
       updated_at = now()
     WHERE tax_summaries.status <> 'FINALIZED'
     RETURNING id`,
    [
      entityId,
      period.id,
      taxRegime,
      entity.taxpayerType,
      nextStatus,
      periodGrossTurnover,
      cumulativeAnnualTurnover,
      exemptTurnover,
      taxableBase,
      taxRate,
      ppnMasukan,
      ppnKeluaran,
      netTaxPayable,
      calculationNotes,
      JSON.stringify(citations),
    ],
  );

  if (upserted.rows.length === 0) {
    const refetched = await getTaxSummary(entityId, period.id);
    if (refetched) return refetched;
  }

  const saved = await getTaxSummary(entityId, period.id);
  if (!saved) {
    throw new LedgerError("Gagal menyimpan perhitungan Ringkasan Pajak", 500);
  }
  return saved;
}

/**
 * Submits a FINALIZE_TAX_SUMMARY checkpoint to Gerbang Persetujuan (ADR-0001).
 * The Ringkasan Pajak is ONLY marked FINALIZED after explicit human approval
 * in decideApprovalRequest().
 */
export async function requestFinalizeTaxSummary(
  entityId: string,
  input: RequestFinalizeTaxSummaryInput = {},
): Promise<{ approvalRequest: ApprovalRequest; taxSummary: TaxSummary }> {
  const parsed = requestFinalizeTaxSummarySchema.parse(input);
  const summary = await calculatePreliminaryTax(entityId, parsed.periodId);

  if (summary.status === "FINALIZED") {
    throw new LedgerError(
      `Ringkasan Pajak untuk periode "${summary.periodLabel}" sudah difinalisasi`,
      409,
    );
  }
  if (summary.status === "PENDING_APPROVAL") {
    throw new LedgerError(
      `Sudah ada pengajuan finalisasi Ringkasan Pajak yang tertunda di Gerbang Persetujuan untuk periode "${summary.periodLabel}"`,
      409,
    );
  }

  const rationale =
    parsed.rationale.length >= 3
      ? parsed.rationale
      : `Pengajuan finalisasi Ringkasan Pajak (${summary.taxRegime === "PPN_PKP" ? "PPN PKP" : "PPh Final UMKM 0,5%"}) periode ${summary.periodLabel}`;

  const evidence: ApprovalEvidenceItem[] = [
    {
      label: "Periode & Rezim Pajak",
      detail: `${summary.periodLabel} • ${summary.taxRegime === "PPN_PKP" ? "PKP (PPN 11%)" : `Non-PKP PPh Final 0,5% (${summary.taxpayerType})`}`,
      refId: summary.periodId,
    },
    summary.taxRegime === "PPN_PKP"
      ? {
          label: "Posisi PPN Neto",
          detail: `PPN Keluaran ${formatRupiahPlain(summary.ppnKeluaran)} − PPN Masukan ${formatRupiahPlain(summary.ppnMasukan)} = ${summary.ppnPosition} ${formatRupiahPlain(summary.netTaxPayable)}`,
          refId: summary.id,
        }
      : {
          label: "Perhitungan PPh Final 0,5%",
          detail: `Omzet Periode ${formatRupiahPlain(summary.periodGrossTurnover)} • Kumulatif ${formatRupiahPlain(summary.cumulativeAnnualTurnover)} • DPP ${formatRupiahPlain(summary.taxableBase)} • Terutang ${formatRupiahPlain(summary.netTaxPayable)}`,
          refId: summary.id,
        },
    {
      label: "Dasar Hukum",
      detail: summary.citations.map((c) => c.code).join("; "),
    },
  ];

  const beforeState = {
    taxSummaryId: summary.id,
    periodId: summary.periodId,
    periodLabel: summary.periodLabel,
    status: summary.status,
    taxRegime: summary.taxRegime,
    netTaxPayable: summary.netTaxPayable,
  };

  const proposedState = {
    taxSummaryId: summary.id,
    periodId: summary.periodId,
    periodLabel: summary.periodLabel,
    status: "FINALIZED",
    taxRegime: summary.taxRegime,
    taxpayerType: summary.taxpayerType,
    periodGrossTurnover: summary.periodGrossTurnover,
    cumulativeAnnualTurnover: summary.cumulativeAnnualTurnover,
    exemptTurnover: summary.exemptTurnover,
    taxableBase: summary.taxableBase,
    ppnMasukan: summary.ppnMasukan,
    ppnKeluaran: summary.ppnKeluaran,
    netTaxPayable: summary.netTaxPayable,
    citations: summary.citations.map((c) => c.code),
  };

  const approvalId = await withTransaction(async (client) => {
    const lockedRes = await client.query<{ id: string; status: TaxSummaryStatus }>(
      `SELECT id, status FROM tax_summaries
       WHERE id = $1 AND entity_id = $2
       FOR UPDATE`,
      [summary.id, entityId],
    );
    const locked = lockedRes.rows[0];
    if (!locked) {
      throw new LedgerError("Ringkasan Pajak tidak ditemukan", 404);
    }
    if (locked.status === "FINALIZED") {
      throw new LedgerError(
        `Ringkasan Pajak untuk periode "${summary.periodLabel}" sudah difinalisasi`,
        409,
      );
    }
    if (locked.status === "PENDING_APPROVAL") {
      throw new LedgerError(
        `Sudah ada pengajuan finalisasi Ringkasan Pajak yang tertunda di Gerbang Persetujuan untuk periode "${summary.periodLabel}"`,
        409,
      );
    }
    if (locked.status !== "DRAFT") {
      throw new LedgerError(
        `Ringkasan Pajak untuk periode "${summary.periodLabel}" tidak berstatus DRAFT`,
        409,
      );
    }

    const approvalRes = await client.query<{ id: string }>(
      `INSERT INTO approval_requests (
         entity_id, request_type, status, target_period_id,
         requested_by, rationale, evidence_summary,
         before_state, proposed_state
       )
       VALUES ($1, 'FINALIZE_TAX_SUMMARY', 'PENDING', $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb)
       RETURNING id`,
      [
        entityId,
        summary.periodId,
        parsed.requestedBy,
        rationale,
        JSON.stringify(evidence),
        JSON.stringify(beforeState),
        JSON.stringify(proposedState),
      ],
    );
    const createdId = approvalRes.rows[0].id;

    await client.query(
      `UPDATE tax_summaries
       SET status = 'PENDING_APPROVAL',
           approval_request_id = $1,
           updated_at = now()
       WHERE id = $2 AND entity_id = $3`,
      [createdId, summary.id, entityId],
    );

    await writeAuditLog(client, {
      entityId,
      actor: parsed.requestedBy,
      action: "SUBMIT_FINALIZE_TAX_SUMMARY_APPROVAL",
      targetType: "TAX_SUMMARY",
      targetId: summary.id,
      rationale,
      beforeState,
      afterState: {
        approvalRequestId: createdId,
        taxSummaryId: summary.id,
        status: "PENDING_APPROVAL",
      },
    });

    return createdId;
  });

  const [approvalRequest, updatedSummary] = await Promise.all([
    getApprovalRequest(entityId, approvalId),
    getTaxSummary(entityId, summary.periodId),
  ]);

  if (!approvalRequest || !updatedSummary) {
    throw new LedgerError(
      "Gagal memuat pengajuan finalisasi Ringkasan Pajak",
      500,
    );
  }

  return { approvalRequest, taxSummary: updatedSummary };
}
