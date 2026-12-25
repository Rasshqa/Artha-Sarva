import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getPdfExportRoute } from "@/app/api/entities/[id]/exports/pdf/route";
import { GET as getCsvExportRoute } from "@/app/api/entities/[id]/exports/csv/route";
import { GET as getTaxRegulationsRoute } from "@/app/api/tax-regulations/route";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import {
  SANDBOX_COOKIE_NAME,
  signSandboxSessionId,
} from "@/lib/auth/sandbox-cookie";
import { DEMO_ENTITY_IDS } from "@/db/seed";
import { handleApiError } from "@/lib/api-error";
import {
  escapeCsvCell,
  generateBalanceSheetCsv,
  generateFinancialStatementsPdf,
  generateIncomeStatementCsv,
  generateLedgerCsv,
  generateTaxSummaryCsv,
  generateTaxSummaryPdf,
} from "@/lib/export";
import { searchTaxRegulation } from "@/lib/tax-regulations";
import { listAuditLogs } from "@/services/audit";
import { createEntity, getEntityContext, listEntities } from "@/services/entities";
import {
  createDraftJournal,
  decideApprovalRequest,
  listJournalEntries,
  submitJournalForApproval,
} from "@/services/ledger";
import { generateFinancialStatements } from "@/services/reports";
import {
  calculatePreliminaryTax,
  getTaxSummary,
  requestFinalizeTaxSummary,
} from "@/services/tax";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

async function postJournalViaApproval(
  entityId: string,
  periodId: string,
  entryDate: string,
  description: string,
  lines: Array<{ accountId: string; debit: number; credit: number; memo?: string }>,
) {
  const draft = await createDraftJournal(entityId, {
    periodId,
    entryDate,
    description,
    lines,
  });
  const approval = await submitJournalForApproval(entityId, draft.id, {
    requestedBy: "Akuntan Uji",
  });
  await decideApprovalRequest(entityId, approval.id, {
    decision: "APPROVE",
    actor: "Akuntan Peninjau",
    reason: "Disetujui untuk pengujian",
  });
}

describe("Laporan Keuangan SAK EMKM, Ringkasan Pajak, Regulasi & Ekspor PDF/CSV (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
    await listEntities(); // auto-seed both demo Entitas + baseline Buku Besar
  });

  afterAll(async () => {
    await closePool();
  });

  it("computes deterministic SAK EMKM Laba Rugi & Neraca with live balance check and excludes unposted drafts", async () => {
    // 1. Non-PKP Demo Entity (Warung Kopi Nusantara)
    const nonPkp = await generateFinancialStatements(DEMO_ENTITY_IDS.NON_PKP);
    expect(nonPkp.postedJournalCount).toBe(4);
    expect(nonPkp.incomeStatement.totalRevenue).toBe(18_500_000);
    expect(nonPkp.incomeStatement.totalExpenses).toBe(12_250_000);
    expect(nonPkp.incomeStatement.netIncome).toBe(6_250_000);

    expect(nonPkp.balanceSheet.totalAssets).toBe(64_250_000);
    expect(nonPkp.balanceSheet.totalLiabilities).toBe(0);
    expect(nonPkp.balanceSheet.currentPeriodEarnings).toBe(6_250_000);
    expect(nonPkp.balanceSheet.totalEquity).toBe(64_250_000);
    expect(nonPkp.balanceSheet.totalLiabilitiesAndEquity).toBe(64_250_000);
    expect(nonPkp.balanceSheet.difference).toBe(0);
    expect(nonPkp.balanceSheet.isBalanced).toBe(true);

    // 2. PKP Demo Entity (CV Dagang Sejahtera Mandiri)
    const pkp = await generateFinancialStatements(DEMO_ENTITY_IDS.PKP);
    expect(pkp.postedJournalCount).toBe(4);
    expect(pkp.incomeStatement.totalRevenue).toBe(40_000_000);
    expect(pkp.incomeStatement.totalExpenses).toBe(31_300_000);
    expect(pkp.incomeStatement.netIncome).toBe(8_700_000);

    expect(pkp.balanceSheet.totalAssets).toBe(133_100_000);
    expect(pkp.balanceSheet.totalLiabilities).toBe(4_400_000);
    expect(pkp.balanceSheet.totalEquity).toBe(128_700_000);
    expect(pkp.balanceSheet.totalLiabilitiesAndEquity).toBe(133_100_000);
    expect(pkp.balanceSheet.difference).toBe(0);
    expect(pkp.balanceSheet.isBalanced).toBe(true);

    // 3. Unposted DRAFT journal MUST NOT affect Laporan Keuangan
    const ctx = (await getEntityContext(DEMO_ENTITY_IDS.NON_PKP))!;
    const byCode = new Map(ctx.accounts.map((a) => [a.code, a]));
    await createDraftJournal(DEMO_ENTITY_IDS.NON_PKP, {
      periodId: ctx.periods[0].id,
      entryDate: "2026-12-20",
      description: "Draf penjualan belum disetujui",
      lines: [
        { accountId: byCode.get("1110")!.id, debit: 5_000_000, credit: 0 },
        { accountId: byCode.get("4110")!.id, debit: 0, credit: 5_000_000 },
      ],
    });

    const afterDraft = await generateFinancialStatements(
      DEMO_ENTITY_IDS.NON_PKP,
    );
    expect(afterDraft.incomeStatement.totalRevenue).toBe(18_500_000);
    expect(afterDraft.balanceSheet.totalAssets).toBe(64_250_000);
    expect(afterDraft.balanceSheet.isBalanced).toBe(true);
  });

  it("computes PPh Final UMKM 0,5% with PP 55/2022 Rp500 jt/tahun threshold for Orang Pribadi vs Badan", async () => {
    // A. Orang Pribadi below Rp500 jt -> PPh Final = Rp0
    const opUnder = await calculatePreliminaryTax(DEMO_ENTITY_IDS.NON_PKP);
    expect(opUnder.taxRegime).toBe("PPH_FINAL_UMKM");
    expect(opUnder.taxpayerType).toBe("ORANG_PRIBADI");
    expect(opUnder.periodGrossTurnover).toBe(18_500_000);
    expect(opUnder.cumulativeAnnualTurnover).toBe(18_500_000);
    expect(opUnder.exemptTurnover).toBe(18_500_000);
    expect(opUnder.taxableBase).toBe(0);
    expect(opUnder.netTaxPayable).toBe(0);
    expect(opUnder.citations.some((c) => c.category === "PP_55_2022")).toBe(true);

    // B. Orang Pribadi crossing Rp500 jt within the period
    const opCtx = (await getEntityContext(DEMO_ENTITY_IDS.NON_PKP))!;
    const opByCode = new Map(opCtx.accounts.map((a) => [a.code, a]));
    await postJournalViaApproval(
      DEMO_ENTITY_IDS.NON_PKP,
      opCtx.periods[0].id,
      "2026-12-22",
      "Penjualan katering korporasi besar",
      [
        { accountId: opByCode.get("1120")!.id, debit: 550_000_000, credit: 0 },
        { accountId: opByCode.get("4110")!.id, debit: 0, credit: 550_000_000 },
      ],
    );

    const opCrossing = await calculatePreliminaryTax(DEMO_ENTITY_IDS.NON_PKP);
    expect(opCrossing.cumulativeAnnualTurnover).toBe(568_500_000);
    expect(opCrossing.exemptTurnover).toBe(500_000_000);
    expect(opCrossing.taxableBase).toBe(68_500_000);
    expect(opCrossing.netTaxPayable).toBe(342_500); // 0.5% * 68,500,000

    // C. Orang Pribadi cumulative across two periods in same year (Nov Rp400 jt + Dec Rp250 jt)
    const opMultiCtx = await createEntity({
      name: "Toko Batik Jogja (OP)",
      taxStatus: "NON_PKP",
      taxpayerType: "ORANG_PRIBADI",
      businessType: "Ritel Batik",
    });
    const opMultiId = opMultiCtx.entity.id;
    const opMultiByCode = new Map(opMultiCtx.accounts.map((a) => [a.code, a]));
    const decPeriod = opMultiCtx.periods[0];
    const novRes = await query<{ id: string }>(
      `INSERT INTO accounting_periods (entity_id, label, start_date, end_date, status)
       VALUES ($1, 'November 2026', '2026-11-01', '2026-11-30', 'TERBUKA')
       RETURNING id`,
      [opMultiId],
    );
    const novPeriodId = novRes.rows[0].id;

    await postJournalViaApproval(
      opMultiId,
      novPeriodId,
      "2026-11-15",
      "Penjualan November 2026",
      [
        { accountId: opMultiByCode.get("1120")!.id, debit: 400_000_000, credit: 0 },
        { accountId: opMultiByCode.get("4110")!.id, debit: 0, credit: 400_000_000 },
      ],
    );
    await postJournalViaApproval(
      opMultiId,
      decPeriod.id,
      "2026-12-10",
      "Penjualan Desember 2026",
      [
        { accountId: opMultiByCode.get("1120")!.id, debit: 250_000_000, credit: 0 },
        { accountId: opMultiByCode.get("4110")!.id, debit: 0, credit: 250_000_000 },
      ],
    );

    const decTax = await calculatePreliminaryTax(opMultiId, decPeriod.id);
    expect(decTax.periodGrossTurnover).toBe(250_000_000);
    expect(decTax.cumulativeAnnualTurnover).toBe(650_000_000);
    expect(decTax.exemptTurnover).toBe(100_000_000); // remaining of Rp500 jt
    expect(decTax.taxableBase).toBe(150_000_000);
    expect(decTax.netTaxPayable).toBe(750_000); // 0.5% * 150,000,000

    // D. Wajib Pajak BADAN Non-PKP -> NO Rp500 jt exemption (0.5% from first rupiah)
    const badanCtx = await createEntity({
      name: "CV Karya Mandiri (Non-PKP Badan)",
      taxStatus: "NON_PKP",
      taxpayerType: "BADAN",
      businessType: "Jasa Konveksi",
    });
    const badanId = badanCtx.entity.id;
    const badanByCode = new Map(badanCtx.accounts.map((a) => [a.code, a]));
    await postJournalViaApproval(
      badanId,
      badanCtx.periods[0].id,
      "2026-12-14",
      "Pendapatan jasa konveksi",
      [
        { accountId: badanByCode.get("1120")!.id, debit: 100_000_000, credit: 0 },
        { accountId: badanByCode.get("4110")!.id, debit: 0, credit: 100_000_000 },
      ],
    );

    const badanTax = await calculatePreliminaryTax(badanId);
    expect(badanTax.taxpayerType).toBe("BADAN");
    expect(badanTax.exemptTurnover).toBe(0);
    expect(badanTax.taxableBase).toBe(100_000_000);
    expect(badanTax.netTaxPayable).toBe(500_000); // 0.5% * 100,000,000
  });

  it("computes PKP PPN Masukan vs PPN Keluaran net Kurang Bayar and Lebih Bayar accurately", async () => {
    // Baseline PKP demo: Keluaran 4.400.000 - Masukan 2.200.000 = Kurang Bayar 2.200.000
    const pkpBase = await calculatePreliminaryTax(DEMO_ENTITY_IDS.PKP);
    expect(pkpBase.taxRegime).toBe("PPN_PKP");
    expect(pkpBase.ppnKeluaran).toBe(4_400_000);
    expect(pkpBase.ppnMasukan).toBe(2_200_000);
    expect(pkpBase.netTaxPayable).toBe(2_200_000);
    expect(pkpBase.ppnPosition).toBe("KURANG_BAYAR");
    expect(pkpBase.citations.some((c) => c.category === "UU_HPP")).toBe(true);
    expect(pkpBase.citations.some((c) => c.category === "PMK_PPN")).toBe(true);

    // Add large purchase with PPN Masukan 3.300.000 -> total Masukan 5.500.000 > Keluaran 4.400.000 -> Lebih Bayar -1.100.000
    const pkpCtx = (await getEntityContext(DEMO_ENTITY_IDS.PKP))!;
    const pkpByCode = new Map(pkpCtx.accounts.map((a) => [a.code, a]));
    await postJournalViaApproval(
      DEMO_ENTITY_IDS.PKP,
      pkpCtx.periods[0].id,
      "2026-12-19",
      "Pembelian stok barang dagang grosir + PPN Masukan 11%",
      [
        { accountId: pkpByCode.get("1150")!.id, debit: 30_000_000, credit: 0 },
        { accountId: pkpByCode.get("1140")!.id, debit: 3_300_000, credit: 0 },
        { accountId: pkpByCode.get("1120")!.id, debit: 0, credit: 33_300_000 },
      ],
    );

    const pkpOverpaid = await calculatePreliminaryTax(DEMO_ENTITY_IDS.PKP);
    expect(pkpOverpaid.ppnKeluaran).toBe(4_400_000);
    expect(pkpOverpaid.ppnMasukan).toBe(5_500_000);
    expect(pkpOverpaid.netTaxPayable).toBe(-1_100_000);
    expect(pkpOverpaid.ppnPosition).toBe("LEBIH_BAYAR");
  });

  it("returns verifiable citations from search_tax_regulation KB and /api/tax-regulations", async () => {
    const pp55 = searchTaxRegulation("500 juta orang pribadi");
    expect(pp55.length).toBeGreaterThan(0);
    expect(pp55[0].id).toBe("PP-55-2022-PASAL-60");
    expect(pp55[0].url).toMatch(/^https:\/\//);

    const ppn = searchTaxRegulation("PPN masukan keluaran");
    expect(ppn.some((r) => r.category === "UU_HPP")).toBe(true);
    expect(ppn.some((r) => r.category === "PMK_PPN")).toBe(true);

    const sak = searchTaxRegulation("neraca", "SAK_EMKM");
    expect(sak.length).toBeGreaterThan(0);
    expect(sak.every((r) => r.category === "SAK_EMKM")).toBe(true);

    // API route check
    const res = await getTaxRegulationsRoute(
      new Request("http://localhost/api/tax-regulations?q=PP%2055"),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.regulations.length).toBeGreaterThan(0);
  });

  it("gates Ringkasan Pajak finalization through Gerbang Persetujuan and logs to Jejak Audit", async () => {
    const ctx = (await getEntityContext(DEMO_ENTITY_IDS.PKP))!;
    const periodId = ctx.periods[0].id;

    // 1. Submit for approval -> PENDING_APPROVAL (not finalized yet)
    const { approvalRequest: req1, taxSummary: pending1 } =
      await requestFinalizeTaxSummary(DEMO_ENTITY_IDS.PKP, {
        periodId,
        requestedBy: "Agen Pembukuan",
        rationale: "Finalisasi PPN Masa Desember 2026",
      });
    expect(req1.requestType).toBe("FINALIZE_TAX_SUMMARY");
    expect(req1.status).toBe("PENDING");
    expect(pending1.status).toBe("PENDING_APPROVAL");
    expect(pending1.finalizedAt).toBeNull();

    // Duplicate submission while pending is rejected
    await expect(
      requestFinalizeTaxSummary(DEMO_ENTITY_IDS.PKP, { periodId }),
    ).rejects.toThrow(/tertunda/i);

    // 2. Rejecting reverts tax summary back to DRAFT
    await decideApprovalRequest(DEMO_ENTITY_IDS.PKP, req1.id, {
      decision: "REJECT",
      actor: "Akuntan Senior",
      reason: "Menunggu faktur pajak masukan tambahan",
    });
    const afterReject = await getTaxSummary(DEMO_ENTITY_IDS.PKP, periodId);
    expect(afterReject?.status).toBe("DRAFT");
    expect(afterReject?.finalizedAt).toBeNull();

    // 3. Resubmit and approve -> FINALIZED + Jejak Audit entry
    const { approvalRequest: req2 } = await requestFinalizeTaxSummary(
      DEMO_ENTITY_IDS.PKP,
      { periodId, requestedBy: "Akuntan" },
    );
    await decideApprovalRequest(DEMO_ENTITY_IDS.PKP, req2.id, {
      decision: "APPROVE",
      actor: "Partner KJA",
      reason: "Perhitungan PPN sudah diverifikasi",
    });

    const finalized = await getTaxSummary(DEMO_ENTITY_IDS.PKP, periodId);
    expect(finalized?.status).toBe("FINALIZED");
    expect(finalized?.finalizedBy).toBe("Partner KJA");
    expect(finalized?.finalizedAt).not.toBeNull();

    // Cannot resubmit after finalized
    await expect(
      requestFinalizeTaxSummary(DEMO_ENTITY_IDS.PKP, { periodId }),
    ).rejects.toThrow(/sudah difinalisasi/i);

    const logs = await listAuditLogs(DEMO_ENTITY_IDS.PKP);
    expect(
      logs.some((l) => l.action === "SUBMIT_FINALIZE_TAX_SUMMARY_APPROVAL"),
    ).toBe(true);
    expect(logs.some((l) => l.action === "REJECT_FINALIZE_TAX_SUMMARY")).toBe(
      true,
    );
    expect(logs.some((l) => l.action === "APPROVED_FINALIZE_TAX_SUMMARY")).toBe(
      true,
    );
  });

  it("generates valid print-ready PDFs and RFC-4180 CSV exports via both library and HTTP routes", async () => {
    const statements = await generateFinancialStatements(DEMO_ENTITY_IDS.PKP);
    const taxSummary = await calculatePreliminaryTax(DEMO_ENTITY_IDS.PKP);
    const postedEntries = await listJournalEntries(
      DEMO_ENTITY_IDS.PKP,
      "POSTED",
    );

    // 1. Direct PDF generation & structural verification via pdf-lib
    const finPdf = await generateFinancialStatementsPdf(statements);
    expect(Buffer.from(finPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsedFin = await PDFDocument.load(finPdf);
    expect(parsedFin.getPageCount()).toBeGreaterThanOrEqual(1);

    const taxPdf = await generateTaxSummaryPdf(
      taxSummary,
      statements.entity,
      statements.period,
    );
    expect(Buffer.from(taxPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsedTax = await PDFDocument.load(taxPdf);
    expect(parsedTax.getPageCount()).toBeGreaterThanOrEqual(1);

    // 2. Direct CSV exports
    const ledgerCsv = generateLedgerCsv(postedEntries);
    expect(ledgerCsv.startsWith("\uFEFF")).toBe(true);
    expect(ledgerCsv).toContain("Nomor Jurnal,Tanggal,Periode");
    expect(ledgerCsv).toContain("JRN-202612-0001");

    const incomeCsv = generateIncomeStatementCsv(statements);
    expect(incomeCsv).toContain("Total Pendapatan,40000000");
    expect(incomeCsv).toContain("Laba (Rugi) Bersih,8700000");

    const balanceCsv = generateBalanceSheetCsv(statements);
    expect(balanceCsv).toContain("Total Aset,133100000");
    expect(balanceCsv).toContain("Status: Seimbang,0");

    const taxCsv = generateTaxSummaryCsv(
      taxSummary,
      statements.entity,
      statements.period,
    );
    expect(taxCsv).toContain("PPN Keluaran 2120 (IDR),4400000");
    expect(taxCsv).toContain("PPN Masukan 1140 (IDR),2200000");

    // 3. HTTP Route Handler checks (scoped to sandbox session owning DEMO_ENTITY_IDS)
    const legacySid = "00000000-0000-4000-8000-000000000099";
    await query(
      "UPDATE entities SET owner_scope = $1 WHERE id IN ($2, $3)",
      [`demo:${legacySid}`, DEMO_ENTITY_IDS.NON_PKP, DEMO_ENTITY_IDS.PKP],
    );
    const cookieHeader = `${SANDBOX_COOKIE_NAME}=${await signSandboxSessionId(legacySid)}`;

    const pdfRes = await getPdfExportRoute(
      new Request(
        `http://localhost/api/entities/${DEMO_ENTITY_IDS.PKP}/exports/pdf?type=financial-statements`,
        { headers: { cookie: cookieHeader } },
      ),
      { params: Promise.resolve({ id: DEMO_ENTITY_IDS.PKP }) },
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    expect(pdfRes.headers.get("content-disposition")).toContain(".pdf");
    const pdfBuf = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(pdfBuf.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const csvRes = await getCsvExportRoute(
      new Request(
        `http://localhost/api/entities/${DEMO_ENTITY_IDS.PKP}/exports/csv?type=neraca`,
        { headers: { cookie: cookieHeader } },
      ),
      { params: Promise.resolve({ id: DEMO_ENTITY_IDS.PKP }) },
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    expect(csvRes.headers.get("content-disposition")).toContain(".csv");
    const csvText = await csvRes.text();
    expect(csvText).toContain("Total Aset,133100000");
  });

  it("neutralizes CSV formula injection, maps PG 22P02 to HTTP 400, and guards FINALIZE_TAX_SUMMARY decisions", async () => {
    // 1. CSV formula injection: strings prefixed with single quote; negative numbers stay numeric
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("-100")).toBe("'-100");
    expect(escapeCsvCell("@import")).toBe("'@import");
    expect(escapeCsvCell(-1_100_000)).toBe("-1100000");

    // 2. handleApiError maps PG 22P02 (invalid UUID syntax) to 400
    const badUuidRes = handleApiError(
      { code: "22P02", message: "invalid input syntax for type uuid" },
      "Fallback error",
    );
    expect(badUuidRes.status).toBe(400);

    // 3. FINALIZE_TAX_SUMMARY rejects EDIT_AND_APPROVE (400) and stale non-PENDING tax summary (409)
    const ctx = (await getEntityContext(DEMO_ENTITY_IDS.PKP))!;
    const periodId = ctx.periods[0].id;
    const { approvalRequest: taxReq, taxSummary } =
      await requestFinalizeTaxSummary(DEMO_ENTITY_IDS.PKP, {
        periodId,
        requestedBy: "Agen Pembukuan",
      });

    await expect(
      decideApprovalRequest(DEMO_ENTITY_IDS.PKP, taxReq.id, {
        decision: "EDIT_AND_APPROVE",
        actor: "Partner KJA",
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    // Simulate stale tax_summaries row no longer matching PENDING_APPROVAL/approval_request_id
    await query(
      `UPDATE tax_summaries SET status = 'DRAFT', approval_request_id = NULL WHERE id = $1`,
      [taxSummary.id],
    );

    await expect(
      decideApprovalRequest(DEMO_ENTITY_IDS.PKP, taxReq.id, {
        decision: "APPROVE",
        actor: "Partner KJA",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
