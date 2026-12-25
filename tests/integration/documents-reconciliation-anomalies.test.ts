import { deflateRawSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import { DEMO_ENTITY_IDS, resetDemoData } from "@/db/seed";
import {
  buildSimpleXlsxBuffer,
  parseBankStatementBuffer,
  parseXlsxToGrid,
} from "@/lib/bank-parser";
import {
  checkDuplicateDocuments,
  detectLedgerAnomalies,
  listAnomalies,
  proposeCorrectionForAnomaly,
} from "@/services/anomalies";
import {
  draftJournalFromDocument,
  listSourceDocuments,
  loadSyntheticSampleKit,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import { getEntityContext, listEntities } from "@/services/entities";
import {
  createDraftJournal,
  decideApprovalRequest,
  listApprovalRequests,
  listJournalEntries,
} from "@/services/ledger";
import {
  listBankMutations,
  parseBankStatement,
  reconcileBankMutations,
} from "@/services/reconciliation";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Ticket #4: Dokumen Sumber, Synthetic Sample Kit, Rekonsiliasi Bank & 5-Class Anomali (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
    await listEntities(); // auto-seeds both demo Entitas + baseline Buku Besar
  });

  afterAll(async () => {
    await closePool();
  });

  it("uploads & extracts Dokumen Sumber with confidence indicators and drafts balanced PKP journal routed to Gerbang Persetujuan", async () => {
    const entityId = DEMO_ENTITY_IDS.PKP;
    const beforePosted = await listJournalEntries(entityId, "POSTED");

    const doc = await uploadAndExtractSourceDocument(entityId, {
      fileName: "faktur-ppn-kopi-2026-12-18.png",
      mimeType: "image/png",
      buffer: Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from("synthetic-png-receipt-ppn-1110000"),
      ]),
      documentType: "INVOICE",
      extractedHint: {
        vendor: "PT Pemasok PKP Andal",
        documentDate: "2026-12-18",
        invoiceNumber: "FP-2026-0091",
        lineItems: [
          {
            name: "Bahan Baku Distribusi Grosir",
            quantity: 10,
            unitPrice: 100000,
            amount: 1000000,
          },
        ],
        subtotal: 1000000,
        taxAmount: 110000,
        totalAmount: 1110000,
        taxHints: ["PPN Masukan 11% dapat dikreditkan"],
        fieldConfidences: {
          vendor: 0.96,
          documentDate: 0.95,
          invoiceNumber: 0.64,
          totalAmount: 0.98,
          taxHints: 0.92,
        },
        overallConfidence: 0.89,
        lowConfidenceFields: ["invoiceNumber"],
        suggestedAccountCode: "5110",
        suggestedPaymentAccountCode: "1120",
        notes: "Nomor faktur kurang jelas",
      },
    });

    expect(doc.status).toBe("EXTRACTED");
    expect(doc.storageBackend).toBe("LOCAL");
    expect(doc.extractedData?.vendor).toBe("PT Pemasok PKP Andal");
    expect(doc.extractedData?.totalAmount).toBe(1110000);
    expect(doc.extractedData?.lowConfidenceFields).toContain("invoiceNumber");
    expect(doc.confidenceScore).toBeGreaterThan(0.8);

    const docs = await listSourceDocuments(entityId);
    expect(docs.some((d) => d.id === doc.id)).toBe(true);

    // Draft & submit to Gerbang Persetujuan (splits 1140 PPN Masukan for PKP)
    const { journal, approval } = await draftJournalFromDocument(
      entityId,
      doc.id,
      { submitForApproval: true },
    );

    expect(journal.sourceType).toBe("AGENT");
    expect(journal.sourceDocumentId).toBe(doc.id);
    expect(journal.totalDebit).toBe(1110000);
    expect(journal.totalCredit).toBe(1110000);
    expect(journal.lines.some((l) => l.accountCode === "1140" && l.debit === 110000)).toBe(true);
    expect(approval).not.toBeNull();
    expect(approval!.status).toBe("PENDING");

    // Buku Besar must remain untouched before human approval
    const afterPosted = await listJournalEntries(entityId, "POSTED");
    expect(afterPosted.length).toBe(beforePosted.length);
  });

  it("loads Synthetic Sample Kit (Muat Sampel Nota & Mutasi BCA) with deliberate duplicate receipt and bank-vs-ledger mismatch", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const result = await loadSyntheticSampleKit(entityId);

    expect(result.documents.length).toBe(3);
    expect(result.importedMutationCount).toBe(4);
    expect(result.reconciliationSummary.matched).toBe(2);
    expect(result.reconciliationSummary.mismatched).toBe(1);
    expect(result.reconciliationSummary.unmatched).toBe(1);

    const classes = new Set(result.anomalies.map((a) => a.anomalyClass));
    expect(classes.has("DUPLICATE_DOCUMENT_OR_TX")).toBe(true);
    expect(classes.has("BANK_MUTATION_MISMATCH")).toBe(true);
    expect(classes.has("MISCLASSIFICATION_OR_TAX_RISK")).toBe(true);

    // Ensure duplicate receipt is flagged as KRITIS
    const dupAnomaly = result.anomalies.find(
      (a) => a.anomalyClass === "DUPLICATE_DOCUMENT_OR_TX",
    );
    expect(dupAnomaly?.severity).toBe("KRITIS");
  });

  it("parses messy Indonesian Mandiri/BRI CSV and XLSX bank statements into Mutasi Bank and reconciles against kas/bank Buku Besar & Draf Jurnal", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const ctx = await getEntityContext(entityId);
    const byCode = new Map(ctx!.accounts.map((a) => [a.code, a]));
    const period = ctx!.periods[0];

    // Create a Draf Jurnal on Bank BCA so reconciliation matches against Draf Jurnal too
    await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-21",
      description: "Pembayaran jasa desain menu kedai",
      lines: [
        { accountId: byCode.get("5240")!.id, debit: 750000, credit: 0 },
        { accountId: byCode.get("1120")!.id, debit: 0, credit: 750000 },
      ],
    });

    // 1. Messy Mandiri semicolon CSV with preamble
    const mandiriCsv = [
      "LAPORAN MUTASI REKENING BANK MANDIRI",
      "No Rekening;1230009988776",
      "",
      "Tanggal Transaksi;Uraian Transaksi;Debit;Kredit;Saldo",
      "05/12/2026;TRANSFER PEMASOK BAHAN BAKU KOPI;6.500.000,00;0,00;28.500.000,00",
      "21/12/2026;BAYAR DESAIN MENU KEDAI;750.000,00;0,00;27.750.000,00",
    ].join("\n");

    const csvParsed = await parseBankStatement(entityId, {
      fileName: "mutasi-mandiri-des2026.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(mandiriCsv, "utf8"),
    });
    expect(csvParsed.mutations.length).toBe(2);
    expect(csvParsed.mutations[0].bankName).toBe("Bank Mandiri");

    // 2. Real XLSX file (BRI-style headers)
    const briXlsx = buildSimpleXlsxBuffer([
      ["PT BANK RAKYAT INDONESIA (BRI)", "", "", "", ""],
      ["Tgl", "Remark", "Mutasi Debet", "Mutasi Kredit", "Saldo"],
      ["10/12/2026", "QRIS SETTLEMENT PENJUALAN", "0", "14.500.000,00", "42.250.000,00"],
      ["22/12/2026", "BIAYA TRANSFER ANTAR BANK", "25.000,00", "0", "42.225.000,00"],
    ]);

    const xlsxParsed = await parseBankStatement(entityId, {
      fileName: "mutasi-bri-des2026.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: briXlsx,
    });
    expect(xlsxParsed.mutations.length).toBe(2);
    expect(xlsxParsed.mutations[0].bankName).toBe("Bank BRI");

    const summary = await reconcileBankMutations(entityId);
    expect(summary.total).toBe(4);
    expect(summary.matched).toBe(3); // 2 POSTED + 1 DRAFT
    expect(summary.unmatched).toBe(1); // 25.000 bank fee

    const allMut = await listBankMutations(entityId);
    expect(allMut.some((m) => m.reconciliationNote.includes("Draf Jurnal"))).toBe(true);
  });

  it("detects all 5 Anomali classes with Kritis/Peringatan/Info severity and routes Ajukan Jurnal Koreksi to Gerbang Persetujuan without mutating Buku Besar", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const ctx = await getEntityContext(entityId);
    const byCode = new Map(ctx!.accounts.map((a) => [a.code, a]));
    const period = ctx!.periods[0];

    // Trigger Class 1 (Duplicate) & Class 2 (Bank Mismatch) via Sample Kit
    await loadSyntheticSampleKit(entityId);

    // Trigger Class 3 (Ketidakseimbangan Jurnal/Neraca) via an unbalanced DRAFT entry
    const unbalEntryRes = await query<{ id: string }>(
      `INSERT INTO journal_entries (
         entity_id, period_id, entry_number, entry_date, description, status, source_type, created_by
       )
       VALUES ($1, $2, 'JRN-202612-9901', '2026-12-23', 'Draf tidak seimbang uji anomali', 'DRAFT', 'MANUAL', 'Tester')
       RETURNING id`,
      [entityId, period.id],
    );
    await query(
      `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
       VALUES
         ($1, $2, $3, 1, 500000, 0, 'Debit 500rb'),
         ($1, $2, $4, 2, 0, 300000, 'Kredit 300rb')`,
      [
        unbalEntryRes.rows[0].id,
        entityId,
        byCode.get("5240")!.id,
        byCode.get("1120")!.id,
      ],
    );

    // Trigger Class 4 (Transaksi Tidak Wajar) via large outlier expense draft
    await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-24",
      description: "Pembelian perlengkapan sangat besar tidak wajar",
      lines: [
        { accountId: byCode.get("5240")!.id, debit: 85000000, credit: 0 },
        { accountId: byCode.get("1120")!.id, debit: 0, credit: 85000000 },
      ],
    });

    // Trigger Class 5 (Potensi Salah Klasifikasi Akun/Pajak) via Non-PKP PPN mention
    await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-24",
      description: "Pembelian barang dengan PPN 11% pada entitas Non-PKP",
      lines: [
        { accountId: byCode.get("5240")!.id, debit: 1110000, credit: 0 },
        { accountId: byCode.get("1120")!.id, debit: 0, credit: 1110000 },
      ],
    });

    const dupOnly = await checkDuplicateDocuments(entityId);
    expect(dupOnly.length).toBeGreaterThanOrEqual(1);

    const allAnomalies = await detectLedgerAnomalies(entityId);
    const detectedClasses = new Set(allAnomalies.map((a) => a.anomalyClass));

    expect(detectedClasses.has("DUPLICATE_DOCUMENT_OR_TX")).toBe(true);
    expect(detectedClasses.has("BANK_MUTATION_MISMATCH")).toBe(true);
    expect(detectedClasses.has("UNBALANCED_JOURNAL_OR_LEDGER")).toBe(true);
    expect(detectedClasses.has("UNUSUAL_TRANSACTION")).toBe(true);
    expect(detectedClasses.has("MISCLASSIFICATION_OR_TAX_RISK")).toBe(true);

    const severities = new Set(allAnomalies.map((a) => a.severity));
    expect(severities.has("KRITIS")).toBe(true);
    expect(severities.has("PERINGATAN")).toBe(true);
    expect(severities.has("INFO")).toBe(true);

    // One-click Ajukan Jurnal Koreksi on:
    // (a) Mismatched bank mutation linked to a POSTED journal -> CORRECTION_JOURNAL
    const postedBefore = await listJournalEntries(entityId, "POSTED");
    const mismatchAnom = allAnomalies.find(
      (a) =>
        a.anomalyClass === "BANK_MUTATION_MISMATCH" &&
        a.relatedJournalEntryId !== null,
    );
    expect(mismatchAnom).toBeDefined();

    const corr1 = await proposeCorrectionForAnomaly(entityId, mismatchAnom!.id);
    expect(corr1.anomaly.status).toBe("CORRECTION_PROPOSED");
    expect(corr1.approval.requestType).toBe("CORRECTION_JOURNAL");
    expect(corr1.approval.status).toBe("PENDING");
    expect(corr1.approval.journalEntry?.totalDebit).toBe(
      corr1.approval.journalEntry?.totalCredit,
    );

    // (b) Unmatched bank admin fee -> POST_JOURNAL draft submitted to Gerbang Persetujuan
    const unmatchedAnom = allAnomalies.find(
      (a) =>
        a.anomalyClass === "BANK_MUTATION_MISMATCH" &&
        a.relatedJournalEntryId === null,
    );
    expect(unmatchedAnom).toBeDefined();

    const corr2 = await proposeCorrectionForAnomaly(entityId, unmatchedAnom!.id);
    expect(corr2.anomaly.status).toBe("CORRECTION_PROPOSED");
    expect(corr2.approval.requestType).toBe("POST_JOURNAL");
    expect(corr2.approval.status).toBe("PENDING");

    // Buku Besar MUST NOT have changed yet!
    const postedAfterPropose = await listJournalEntries(entityId, "POSTED");
    expect(postedAfterPropose.length).toBe(postedBefore.length);

    // Pending approvals exist in Gerbang Persetujuan
    const pendingApprovals = await listApprovalRequests(entityId, "PENDING");
    expect(pendingApprovals.requests.length).toBe(2);
    expect(pendingApprovals.pendingCount).toBe(2);

    // Approving one commits it cleanly to Buku Besar
    await decideApprovalRequest(entityId, corr1.approval.id, {
      decision: "APPROVE",
      actor: "Akuntan Senior",
      reason: "Selisih mutasi bank diverifikasi",
    });
    const postedAfterApprove = await listJournalEntries(entityId, "POSTED");
    expect(postedAfterApprove.length).toBe(postedBefore.length + 1);

    // Reset Data Demo cascades cleanly across source_documents, bank_mutations, anomalies
    await resetDemoData();
    expect(await listSourceDocuments(entityId)).toHaveLength(0);
    expect(await listBankMutations(entityId)).toHaveLength(0);
    expect(await listAnomalies(entityId)).toHaveLength(0);
  });

  it("rejects truncated ZIP and ZIP bomb payloads in parseBankStatementBuffer/parseXlsxToGrid", async () => {
    // 1. Truncated ZIP header
    const valid = buildSimpleXlsxBuffer([
      ["Tanggal", "Keterangan", "Debit", "Kredit"],
      ["01/12/2026", "Tes", "10000", "0"],
    ]);
    await expect(
      parseBankStatementBuffer({
        buffer: valid.subarray(0, valid.length - 10),
        fileName: "broken.xlsx",
      }),
    ).rejects.toThrow(/tidak valid|terpotong/i);

    // 2. Deflate bomb exceeding 16 MB uncompressed limit
    const nameBuf = Buffer.from("xl/worksheets/sheet1.xml", "utf8");
    const bigPayload = Buffer.alloc(17 * 1024 * 1024, 0x20); // 17 MB of spaces compresses tiny
    const compressed = deflateRawSync(bigPayload);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(bigPayload.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10); // deflate
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(100, 24); // lie about uncompressed size to exercise maxOutputLength guard
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(0, 42);
    nameBuf.copy(central, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(central.length, 12);
    eocd.writeUInt32LE(local.length + compressed.length, 16);

    const zipBomb = Buffer.concat([local, compressed, central, eocd]);
    expect(() => parseXlsxToGrid(zipBomb)).toThrow(/16 MB|dekompresi/i);
  });

  it("credits cash for bank inflow shortfall and rejects RESOLVED/DISMISSED anomalies in proposeCorrectionForAnomaly", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const ctx = (await getEntityContext(entityId))!;
    const byCode = new Map(ctx.accounts.map((a) => [a.code, a]));
    const period = ctx.periods[0];

    // Post an inflow journal: Dr Bank 1120 Rp 5.000.000, Cr Pendapatan 4110 Rp 5.000.000
    const draft = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-20",
      description: "Penerimaan transfer pelanggan",
      lines: [
        { accountId: byCode.get("1120")!.id, debit: 5_000_000, credit: 0 },
        { accountId: byCode.get("4110")!.id, debit: 0, credit: 5_000_000 },
      ],
    });
    const reqRes = await query<{ id: string }>(
      `INSERT INTO approval_requests (entity_id, request_type, status, target_journal_entry_id, target_period_id, requested_by, rationale, proposed_state)
       VALUES ($1, 'POST_JOURNAL', 'PENDING', $2, $3, 'Tester', 'Uji inflow', '{}'::jsonb)
       RETURNING id`,
      [entityId, draft.id, period.id],
    );
    await query(
      `UPDATE journal_entries SET status = 'PENDING_APPROVAL' WHERE id = $1`,
      [draft.id],
    );
    await decideApprovalRequest(entityId, reqRes.rows[0].id, {
      decision: "APPROVE",
      actor: "Akuntan",
    });

    // Bank actually received only Rp 4.800.000 (shortfall of Rp 200.000)
    const anomRes = await query<{ id: string }>(
      `INSERT INTO anomalies (entity_id, anomaly_class, severity, status, title, description, dedupe_key, related_journal_entry_id, metadata)
       VALUES ($1, 'BANK_MUTATION_MISMATCH', 'KRITIS', 'OPEN', 'Selisih inflow', 'Kurang Rp 200.000', 'inflow-shortfall-test', $2, $3::jsonb)
       RETURNING id`,
      [entityId, draft.id, JSON.stringify({ bankAmount: 4_800_000 })],
    );

    const { approval } = await proposeCorrectionForAnomaly(
      entityId,
      anomRes.rows[0].id,
    );
    const cashLine = approval.journalEntry!.lines.find(
      (l) => l.accountCode === "1120",
    );
    expect(cashLine?.debit).toBe(0);
    expect(cashLine?.credit).toBe(200_000);

    // Reject RESOLVED anomaly
    const resolvedRes = await query<{ id: string }>(
      `INSERT INTO anomalies (entity_id, anomaly_class, severity, status, title, description, dedupe_key)
       VALUES ($1, 'UNUSUAL_TRANSACTION', 'INFO', 'RESOLVED', 'Sudah selesai', 'Resolved', 'resolved-test')
       RETURNING id`,
      [entityId],
    );
    await expect(
      proposeCorrectionForAnomaly(entityId, resolvedRes.rows[0].id),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
