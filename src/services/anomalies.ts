import type { PoolClient } from "pg";
import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { writeAuditLog } from "@/services/audit";
import { listSourceDocuments } from "@/services/documents";
import { getEntityContext } from "@/services/entities";
import {
  LedgerError,
  createDraftJournal,
  getJournalEntry,
  listJournalEntries,
  requestCorrectionJournal,
  submitJournalForApproval,
} from "@/services/ledger";
import { listBankMutations } from "@/services/reconciliation";
import type {
  Anomaly,
  AnomalyClass,
  AnomalySeverity,
  AnomalyStatus,
  ApprovalRequest,
} from "@/types/domain";

interface AnomalyRow {
  id: string;
  entity_id: string;
  anomaly_class: AnomalyClass;
  severity: AnomalySeverity;
  status: AnomalyStatus;
  title: string;
  description: string;
  dedupe_key: string;
  related_document_id: string | null;
  related_journal_entry_id: string | null;
  related_bank_mutation_id: string | null;
  proposed_correction_approval_id: string | null;
  metadata: Record<string, unknown> | null;
  detected_at: Date | string;
  resolved_at: Date | string | null;
}

interface CandidateAnomaly {
  anomalyClass: AnomalyClass;
  severity: AnomalySeverity;
  title: string;
  description: string;
  dedupeKey: string;
  relatedDocumentId?: string | null;
  relatedJournalEntryId?: string | null;
  relatedBankMutationId?: string | null;
  metadata?: Record<string, unknown>;
}

function toIsoTimestamp(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapAnomaly(row: AnomalyRow): Anomaly {
  return {
    id: row.id,
    entityId: row.entity_id,
    anomalyClass: row.anomaly_class,
    severity: row.severity,
    status: row.status,
    title: row.title,
    description: row.description,
    dedupeKey: row.dedupe_key,
    relatedDocumentId: row.related_document_id,
    relatedJournalEntryId: row.related_journal_entry_id,
    relatedBankMutationId: row.related_bank_mutation_id,
    proposedCorrectionApprovalId: row.proposed_correction_approval_id,
    metadata: row.metadata ?? {},
    detectedAt: toIsoTimestamp(row.detected_at) ?? "",
    resolvedAt: toIsoTimestamp(row.resolved_at),
  };
}

async function upsertCandidateAnomalies(
  client: PoolClient,
  entityId: string,
  candidates: CandidateAnomaly[],
): Promise<void> {
  for (const c of candidates) {
    await client.query(
      `INSERT INTO anomalies (
         entity_id, anomaly_class, severity, status, title, description,
         dedupe_key, related_document_id, related_journal_entry_id,
         related_bank_mutation_id, metadata
       )
       VALUES ($1, $2, $3, 'OPEN', $4, $5, $6, $7, $8, $9, $10::jsonb)
       ON CONFLICT (entity_id, dedupe_key)
       DO UPDATE SET
         severity = EXCLUDED.severity,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         related_document_id = EXCLUDED.related_document_id,
         related_journal_entry_id = EXCLUDED.related_journal_entry_id,
         related_bank_mutation_id = EXCLUDED.related_bank_mutation_id,
         metadata = EXCLUDED.metadata`,
      [
        entityId,
        c.anomalyClass,
        c.severity,
        c.title,
        c.description,
        c.dedupeKey,
        c.relatedDocumentId ?? null,
        c.relatedJournalEntryId ?? null,
        c.relatedBankMutationId ?? null,
        JSON.stringify(c.metadata ?? {}),
      ],
    );
  }
}

export async function listAnomalies(entityId: string): Promise<Anomaly[]> {
  await ensureDemoSeeded();
  const res = await query<AnomalyRow>(
    `SELECT * FROM anomalies
     WHERE entity_id = $1
     ORDER BY
       CASE severity WHEN 'KRITIS' THEN 1 WHEN 'PERINGATAN' THEN 2 ELSE 3 END,
       detected_at DESC`,
    [entityId],
  );
  return res.rows.map(mapAnomaly);
}

/**
 * Class 1: Duplikat Dokumen/Transaksi
 */
export async function checkDuplicateDocuments(
  entityId: string,
  actor = "Agen Pembukuan",
): Promise<Anomaly[]> {
  await ensureDemoSeeded();
  const [docs, journals] = await Promise.all([
    listSourceDocuments(entityId),
    listJournalEntries(entityId),
  ]);

  const candidates: CandidateAnomaly[] = [];

  // 1a. Exact content hash duplicates across source_documents
  const byHash = new Map<string, typeof docs>();
  for (const doc of docs) {
    if (doc.documentType === "BANK_STATEMENT") continue;
    const list = byHash.get(doc.contentHash) ?? [];
    list.push(doc);
    byHash.set(doc.contentHash, list);
  }

  for (const [hash, group] of byHash.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    const original = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      candidates.push({
        anomalyClass: "DUPLICATE_DOCUMENT_OR_TX",
        severity: "KRITIS",
        title: `Duplikat Dokumen Sumber: ${dup.fileName}`,
        description: `File "${dup.fileName}" identik (hash sama) dengan "${original.fileName}"${
          dup.extractedData
            ? ` — ${dup.extractedData.vendor}, Rp ${dup.extractedData.totalAmount.toLocaleString("id-ID")}`
            : ""
        }. Jangan posting dua kali.`,
        dedupeKey: `dup-hash:${hash.slice(0, 16)}:${dup.id}`,
        relatedDocumentId: dup.id,
        metadata: {
          originalDocumentId: original.id,
          originalFileName: original.fileName,
          duplicateFileName: dup.fileName,
          amount: dup.extractedData?.totalAmount ?? 0,
        },
      });
    }
  }

  // 1b. Semantic duplicates across extracted source_documents (vendor + date + total)
  const bySemantic = new Map<string, typeof docs>();
  for (const doc of docs) {
    if (!doc.extractedData || doc.documentType === "BANK_STATEMENT") continue;
    const key = `${doc.extractedData.vendor.toLowerCase().trim()}|${doc.extractedData.documentDate}|${Math.round(doc.extractedData.totalAmount)}`;
    const list = bySemantic.get(key) ?? [];
    list.push(doc);
    bySemantic.set(key, list);
  }

  for (const [semKey, group] of bySemantic.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    const original = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      if (dup.contentHash === original.contentHash) continue; // already flagged as exact hash dup
      candidates.push({
        anomalyClass: "DUPLICATE_DOCUMENT_OR_TX",
        severity: "PERINGATAN",
        title: `Potensi Nota Duplikat: ${dup.extractedData?.vendor ?? dup.fileName}`,
        description: `Dokumen "${dup.fileName}" memiliki pemasok, tanggal (${dup.extractedData?.documentDate}), dan nominal (Rp ${dup.extractedData?.totalAmount.toLocaleString("id-ID")}) yang sama dengan "${original.fileName}".`,
        dedupeKey: `dup-semantic:${semKey}:${dup.id}`,
        relatedDocumentId: dup.id,
        metadata: {
          originalDocumentId: original.id,
          duplicateDocumentId: dup.id,
          amount: dup.extractedData?.totalAmount ?? 0,
        },
      });
    }
  }

  // 1c. Duplicate journals (non-rejected, non-correction, same entry_date + totalDebit + description)
  const activeJournals = journals.filter(
    (j) => j.status !== "REJECTED" && j.sourceType !== "CORRECTION",
  );
  const byJournalSig = new Map<string, typeof activeJournals>();
  for (const j of activeJournals) {
    const sig = `${j.entryDate}|${Math.round(j.totalDebit)}|${j.description.toLowerCase().trim()}`;
    const list = byJournalSig.get(sig) ?? [];
    list.push(j);
    byJournalSig.set(sig, list);
  }
  for (const [, group] of byJournalSig.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    const original = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      candidates.push({
        anomalyClass: "DUPLICATE_DOCUMENT_OR_TX",
        severity: "PERINGATAN",
        title: `Potensi Duplikat Jurnal: ${dup.entryNumber}`,
        description: `Jurnal ${dup.entryNumber} (${dup.entryDate}, Rp ${dup.totalDebit.toLocaleString("id-ID")}) memiliki tanggal, deskripsi, dan nominal identik dengan ${original.entryNumber}.`,
        dedupeKey: `dup-journal:${original.id}:${dup.id}`,
        relatedJournalEntryId: dup.id,
        metadata: {
          originalJournalEntryId: original.id,
          originalEntryNumber: original.entryNumber,
          amount: dup.totalDebit,
        },
      });
    }
  }

  if (candidates.length > 0) {
    await withTransaction(async (client) => {
      await upsertCandidateAnomalies(client, entityId, candidates);
      await writeAuditLog(client, {
        entityId,
        actor,
        action: "CHECK_DUPLICATE_DOCUMENTS",
        targetType: "ANOMALY",
        targetId: null,
        rationale: `Deteksi duplikat menemukan ${candidates.length} Anomali Duplikat Dokumen/Transaksi`,
        beforeState: null,
        afterState: { detectedCount: candidates.length },
      });
    });
  }

  const all = await listAnomalies(entityId);
  return all.filter((a) => a.anomalyClass === "DUPLICATE_DOCUMENT_OR_TX");
}

/**
 * Evaluates all 5 Anomali classes and persists findings to `anomalies`.
 */
export async function detectLedgerAnomalies(
  entityId: string,
  actor = "Agen Pembukuan",
): Promise<Anomaly[]> {
  await ensureDemoSeeded();
  const ctx = await getEntityContext(entityId);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);

  // Class 1: Duplikat Dokumen/Transaksi
  await checkDuplicateDocuments(entityId, actor);

  const [docs, mutations, journals] = await Promise.all([
    listSourceDocuments(entityId),
    listBankMutations(entityId),
    listJournalEntries(entityId),
  ]);

  const candidates: CandidateAnomaly[] = [];

  // Class 2: Selisih Mutasi Bank
  for (const mut of mutations) {
    if (mut.reconciliationStatus === "MISMATCHED") {
      candidates.push({
        anomalyClass: "BANK_MUTATION_MISMATCH",
        severity: "KRITIS",
        title: `Selisih Nominal Mutasi Bank (${mut.mutationDate})`,
        description: `${mut.description} — ${mut.reconciliationNote}`,
        dedupeKey: `bank-mismatch:${mut.id}`,
        relatedBankMutationId: mut.id,
        relatedJournalEntryId: mut.matchedJournalEntryId,
        metadata: {
          bankAmount: mut.amount,
          direction: mut.direction,
          mutationDate: mut.mutationDate,
          reconciliationStatus: mut.reconciliationStatus,
        },
      });
    } else if (mut.reconciliationStatus === "UNMATCHED") {
      candidates.push({
        anomalyClass: "BANK_MUTATION_MISMATCH",
        severity: mut.amount >= 1_000_000 ? "KRITIS" : "PERINGATAN",
        title: `Mutasi Bank Belum Tercatat: ${mut.description.slice(0, 60)}`,
        description: `Mutasi ${mut.bankName} (${mut.mutationDate}, ${mut.direction} Rp ${mut.amount.toLocaleString("id-ID")}) belum memiliki pasangan di Buku Besar atau Draf Jurnal.`,
        dedupeKey: `bank-unmatched:${mut.id}`,
        relatedBankMutationId: mut.id,
        metadata: {
          bankAmount: mut.amount,
          direction: mut.direction,
          mutationDate: mut.mutationDate,
          reconciliationStatus: mut.reconciliationStatus,
        },
      });
    }
  }

  // Class 3: Ketidakseimbangan Jurnal/Neraca
  let postedTotalDebit = 0;
  let postedTotalCredit = 0;
  for (const j of journals) {
    if (j.status === "POSTED") {
      postedTotalDebit += j.totalDebit;
      postedTotalCredit += j.totalCredit;
    }
    if (
      j.status !== "REJECTED" &&
      (j.lines.length < 2 || Math.abs(j.totalDebit - j.totalCredit) > 0.01)
    ) {
      const diff = Math.abs(j.totalDebit - j.totalCredit);
      candidates.push({
        anomalyClass: "UNBALANCED_JOURNAL_OR_LEDGER",
        severity: "KRITIS",
        title: `Jurnal Tidak Seimbang: ${j.entryNumber}`,
        description: `Jurnal ${j.entryNumber} (${j.status}) memiliki Total Debit Rp ${j.totalDebit.toLocaleString("id-ID")} ≠ Total Kredit Rp ${j.totalCredit.toLocaleString("id-ID")} (selisih Rp ${diff.toLocaleString("id-ID")}).`,
        dedupeKey: `unbalanced-journal:${j.id}`,
        relatedJournalEntryId: j.id,
        metadata: {
          totalDebit: j.totalDebit,
          totalCredit: j.totalCredit,
          diff,
        },
      });
    }
  }
  if (Math.abs(postedTotalDebit - postedTotalCredit) > 0.01) {
    candidates.push({
      anomalyClass: "UNBALANCED_JOURNAL_OR_LEDGER",
      severity: "KRITIS",
      title: "Ketidakseimbangan Neraca Saldo Buku Besar",
      description: `Total Debit Buku Besar (Rp ${postedTotalDebit.toLocaleString("id-ID")}) tidak sama dengan Total Kredit (Rp ${postedTotalCredit.toLocaleString("id-ID")}).`,
      dedupeKey: `unbalanced-ledger:${entityId}`,
      metadata: {
        postedTotalDebit,
        postedTotalCredit,
      },
    });
  }

  // Class 4: Transaksi Tidak Wajar
  const nonSeedJournals = journals.filter(
    (j) =>
      j.status !== "REJECTED" &&
      j.sourceType !== "SEED" &&
      j.sourceType !== "CORRECTION",
  );
  const allNonZeroTotals = journals
    .filter((j) => j.status !== "REJECTED" && j.totalDebit > 0)
    .map((j) => j.totalDebit)
    .sort((a, b) => a - b);
  const median =
    allNonZeroTotals.length > 0
      ? allNonZeroTotals[Math.floor(allNonZeroTotals.length / 2)]
      : 5_000_000;
  const outlierThreshold = Math.max(10_000_000, median * 2.5);

  for (const j of nonSeedJournals) {
    if (j.totalDebit >= outlierThreshold) {
      candidates.push({
        anomalyClass: "UNUSUAL_TRANSACTION",
        severity: "PERINGATAN",
        title: `Nominal Transaksi Tidak Wajar: ${j.entryNumber}`,
        description: `Transaksi "${j.description}" bernilai Rp ${j.totalDebit.toLocaleString("id-ID")}, jauh di atas median transaksi historis Entitas (Rp ${median.toLocaleString("id-ID")}).`,
        dedupeKey: `unusual-outlier:${j.id}`,
        relatedJournalEntryId: j.id,
        metadata: {
          amount: j.totalDebit,
          median,
          threshold: outlierThreshold,
        },
      });
    } else {
      const largeCashOut = j.lines.find(
        (l) => l.accountCode === "1110" && l.credit >= 5_000_000,
      );
      if (largeCashOut) {
        candidates.push({
          anomalyClass: "UNUSUAL_TRANSACTION",
          severity: "INFO",
          title: `Pengeluaran Kas Kecil Besar: ${j.entryNumber}`,
          description: `Pengeluaran tunai dari 1110 Kas Kecil sebesar Rp ${largeCashOut.credit.toLocaleString("id-ID")} pada "${j.description}" disarankan melalui transfer bank untuk jejak audit.`,
          dedupeKey: `unusual-cash:${j.id}`,
          relatedJournalEntryId: j.id,
          metadata: {
            amount: largeCashOut.credit,
            accountCode: "1110",
          },
        });
      }
    }
  }

  // Class 5: Potensi Salah Klasifikasi Akun/Pajak
  for (const j of journals) {
    if (j.status === "REJECTED" || j.sourceType === "CORRECTION") continue;

    const hasPpnAccount = j.lines.some(
      (l) => l.accountCode === "1140" || l.accountCode === "2120",
    );
    const mentionsPpn = /\bppn\b|faktur\s*pajak/i.test(
      `${j.description} ${j.rationale} ${j.lines.map((l) => l.memo).join(" ")}`,
    );

    if (ctx.entity.taxStatus === "NON_PKP" && (hasPpnAccount || mentionsPpn)) {
      candidates.push({
        anomalyClass: "MISCLASSIFICATION_OR_TAX_RISK",
        severity: "KRITIS",
        title: `Risiko Pajak Non-PKP pada ${j.entryNumber}`,
        description: `Entitas berstatus Non-PKP tidak berhak memungut PPN Keluaran atau mengkreditkan PPN Masukan, namun jurnal "${j.description}" merujuk PPN.`,
        dedupeKey: `tax-nonpkp-ppn:${j.id}`,
        relatedJournalEntryId: j.id,
        metadata: { taxStatus: ctx.entity.taxStatus },
      });
    }

    if (
      ctx.entity.taxStatus === "PKP" &&
      mentionsPpn &&
      !hasPpnAccount
    ) {
      candidates.push({
        anomalyClass: "MISCLASSIFICATION_OR_TAX_RISK",
        severity: "PERINGATAN",
        title: `PPN Belum Dipisahkan pada ${j.entryNumber}`,
        description: `Entitas PKP mencatat transaksi "${j.description}" yang menyebut PPN/Faktur Pajak tanpa akun 1140 PPN Masukan atau 2120 PPN Keluaran.`,
        dedupeKey: `tax-pkp-missing-ppn:${j.id}`,
        relatedJournalEntryId: j.id,
        metadata: { taxStatus: ctx.entity.taxStatus },
      });
    }

    const abnormalRevenueDebit = j.lines.find(
      (l) => l.accountCategory === "PENDAPATAN" && l.debit > 0,
    );
    const abnormalExpenseCredit = j.lines.find(
      (l) => l.accountCategory === "BEBAN" && l.credit > 0,
    );
    if (abnormalRevenueDebit || abnormalExpenseCredit) {
      const bad = abnormalRevenueDebit ?? abnormalExpenseCredit!;
      candidates.push({
        anomalyClass: "MISCLASSIFICATION_OR_TAX_RISK",
        severity: "PERINGATAN",
        title: `Posisi Saldo Akun Tidak Lazim: ${j.entryNumber}`,
        description: `Akun ${bad.accountCode} ${bad.accountName} (${bad.accountCategory}) dicatat di sisi ${
          bad.debit > 0 ? "Debit" : "Kredit"
        } pada jurnal non-koreksi.`,
        dedupeKey: `misclass-abnormal-side:${j.id}:${bad.accountCode}`,
        relatedJournalEntryId: j.id,
        metadata: {
          accountCode: bad.accountCode,
          accountCategory: bad.accountCategory,
        },
      });
    }
  }

  // Also surface low-confidence extracted documents as INFO tax/classification review items
  for (const doc of docs) {
    if (
      doc.documentType !== "BANK_STATEMENT" &&
      doc.extractedData &&
      Array.isArray(doc.extractedData.lowConfidenceFields) &&
      doc.extractedData.lowConfidenceFields.length > 0
    ) {
      candidates.push({
        anomalyClass: "MISCLASSIFICATION_OR_TAX_RISK",
        severity: "INFO",
        title: `Perlu Verifikasi Klasifikasi/Ekstraksi: ${doc.fileName}`,
        description: `Bidang dengan keyakinan rendah (${doc.extractedData.lowConfidenceFields.join(", ")}) pada ${doc.extractedData.vendor}; tinjau sebelum finalisasi klasifikasi akun/pajak.`,
        dedupeKey: `low-conf-doc:${doc.id}`,
        relatedDocumentId: doc.id,
        metadata: {
          lowConfidenceFields: doc.extractedData.lowConfidenceFields,
          overallConfidence: doc.extractedData.overallConfidence,
        },
      });
    }
  }

  await withTransaction(async (client) => {
    await upsertCandidateAnomalies(client, entityId, candidates);
    await writeAuditLog(client, {
      entityId,
      actor,
      action: "DETECT_LEDGER_ANOMALIES",
      targetType: "ANOMALY",
      targetId: null,
      rationale: `Pemindaian 5 kelas Anomali selesai (${candidates.length} temuan dievaluasi)`,
      beforeState: null,
      afterState: { evaluatedCount: candidates.length },
    });
  });

  return listAnomalies(entityId);
}

/**
 * One-click "Ajukan Jurnal Koreksi":
 * Always creates a balanced Draf Jurnal / Jurnal Koreksi proposal and submits it
 * to Gerbang Persetujuan — NEVER mutates Buku Besar directly.
 */
export async function proposeCorrectionForAnomaly(
  entityId: string,
  anomalyId: string,
  actor = "Agen Pembukuan",
): Promise<{ anomaly: Anomaly; approval: ApprovalRequest }> {
  await ensureDemoSeeded();

  const anomalyRes = await query<AnomalyRow>(
    "SELECT * FROM anomalies WHERE id = $1 AND entity_id = $2",
    [anomalyId, entityId],
  );
  const row = anomalyRes.rows[0];
  if (!row) {
    throw new LedgerError("Anomali tidak ditemukan", 404);
  }
  const anomaly = mapAnomaly(row);

  if (anomaly.status === "RESOLVED" || anomaly.status === "DISMISSED") {
    throw new LedgerError(
      `Anomali sudah berstatus ${anomaly.status} dan tidak dapat diajukan Jurnal Koreksi`,
      409,
    );
  }
  if (anomaly.status === "CORRECTION_PROPOSED" && anomaly.proposedCorrectionApprovalId) {
    throw new LedgerError(
      "Usulan Jurnal Koreksi untuk Anomali ini sudah diajukan ke Gerbang Persetujuan",
      409,
    );
  }

  const ctx = await getEntityContext(entityId);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);

  const openPeriod = ctx.periods.find((p) => p.status === "TERBUKA");
  if (!openPeriod) {
    throw new LedgerError(
      "Tidak ada Periode Akuntansi Terbuka untuk membuat Jurnal Koreksi",
      409,
    );
  }

  const byCode = new Map(ctx.accounts.map((a) => [a.code, a]));
  const bankAcc =
    byCode.get("1120") ?? ctx.accounts.find((a) => a.isCashOrBank);
  const bankAdminAcc = byCode.get("5260") ?? byCode.get("5240");
  const operationalAcc = byCode.get("5240") ?? bankAdminAcc;
  const revenueAcc = byCode.get("4120") ?? byCode.get("4110");

  if (!bankAcc || !operationalAcc || !revenueAcc) {
    throw new LedgerError("Daftar Akun Entitas tidak lengkap", 400);
  }

  let approval: ApprovalRequest;

  // Case A: Anomaly linked to a POSTED journal entry -> create reversing Jurnal Koreksi via requestCorrectionJournal
  const linkedJournal = anomaly.relatedJournalEntryId
    ? await getJournalEntry(entityId, anomaly.relatedJournalEntryId)
    : null;

  if (linkedJournal && linkedJournal.status === "POSTED") {
    // Check if it's a bank mutation amount mismatch -> adjust by the difference, else full reversal
    const bankAmount =
      typeof anomaly.metadata.bankAmount === "number"
        ? anomaly.metadata.bankAmount
        : null;
    const cashLine = linkedJournal.lines.find(
      (l) => l.accountCode === "1120" || l.accountCode === "1110",
    );

    let correctionLines: Array<{
      accountId: string;
      debit: number;
      credit: number;
      memo: string;
    }>;
    let description: string;

    if (
      anomaly.anomalyClass === "BANK_MUTATION_MISMATCH" &&
      bankAmount !== null &&
      cashLine
    ) {
      const ledgerCashAmt = cashLine.credit > 0 ? cashLine.credit : cashLine.debit;
      const diff = Math.round(Math.abs(bankAmount - ledgerCashAmt) * 100) / 100;
      if (diff > 0) {
        const shouldCreditCash =
          (cashLine.credit > 0 && bankAmount > ledgerCashAmt) ||
          (cashLine.debit > 0 && bankAmount < ledgerCashAmt);
        correctionLines = shouldCreditCash
          ? [
              {
                accountId: operationalAcc.id,
                debit: diff,
                credit: 0,
                memo: `Penyesuaian selisih mutasi bank atas ${linkedJournal.entryNumber}`,
              },
              {
                accountId: cashLine.accountId,
                debit: 0,
                credit: diff,
                memo: `Penyesuaian saldo Bank BCA atas ${linkedJournal.entryNumber}`,
              },
            ]
          : [
              {
                accountId: cashLine.accountId,
                debit: diff,
                credit: 0,
                memo: `Penyesuaian selisih mutasi bank atas ${linkedJournal.entryNumber}`,
              },
              {
                accountId: operationalAcc.id,
                debit: 0,
                credit: diff,
                memo: `Penyesuaian beban/penerimaan atas ${linkedJournal.entryNumber}`,
              },
            ];
        description = `Jurnal Koreksi selisih mutasi bank untuk ${linkedJournal.entryNumber}`;
      } else {
        correctionLines = linkedJournal.lines.map((l) => ({
          accountId: l.accountId,
          debit: l.credit,
          credit: l.debit,
          memo: `Pembalikan ${linkedJournal.entryNumber}: ${l.memo}`,
        }));
        description = `Jurnal Koreksi pembalikan ${linkedJournal.entryNumber}`;
      }
    } else {
      correctionLines = linkedJournal.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.credit,
        credit: l.debit,
        memo: `Koreksi pembalikan ${linkedJournal.entryNumber}: ${l.memo}`,
      }));
      description = `Jurnal Koreksi untuk Anomali: ${anomaly.title}`.slice(0, 280);
    }

    approval = await requestCorrectionJournal(entityId, linkedJournal.id, {
      periodId: openPeriod.id,
      entryDate: openPeriod.endDate,
      description,
      rationale: `Ajukan Jurnal Koreksi dari Anomali [${anomaly.anomalyClass}]: ${anomaly.description}`.slice(
        0,
        580,
      ),
      requestedBy: actor,
      lines: correctionLines,
    });
  } else {
    // Case B: Unmatched bank mutation or document/unposted anomaly -> create balanced Draf Jurnal & submit to Gerbang Persetujuan
    let entryDate = openPeriod.endDate;
    let amount = 100000;
    let lines: Array<{
      accountId: string;
      debit: number;
      credit: number;
      memo: string;
    }>;
    let description = `Penyesuaian Anomali: ${anomaly.title}`.slice(0, 280);

    if (anomaly.relatedBankMutationId) {
      const mutRes = await query<{
        mutation_date: Date | string;
        description: string;
        direction: "CR" | "DB";
        amount: string | number;
      }>(
        "SELECT mutation_date, description, direction, amount FROM bank_mutations WHERE id = $1 AND entity_id = $2",
        [anomaly.relatedBankMutationId, entityId],
      );
      const mut = mutRes.rows[0];
      if (mut) {
        const mutDate =
          mut.mutation_date instanceof Date
            ? mut.mutation_date.toISOString().slice(0, 10)
            : String(mut.mutation_date).slice(0, 10);
        if (mutDate >= openPeriod.startDate && mutDate <= openPeriod.endDate) {
          entryDate = mutDate;
        }
        amount = Math.round(Number(mut.amount) * 100) / 100;
        const isBankAdmin = /adm|biaya\s*bank|admin/i.test(mut.description);
        description = `Penyesuaian Mutasi Bank: ${mut.description}`.slice(0, 280);

        if (mut.direction === "DB") {
          lines = [
            {
              accountId: (isBankAdmin ? bankAdminAcc : operationalAcc)!.id,
              debit: amount,
              credit: 0,
              memo: mut.description,
            },
            {
              accountId: bankAcc.id,
              debit: 0,
              credit: amount,
              memo: `Mutasi Bank keluar (${mutDate})`,
            },
          ];
        } else {
          lines = [
            {
              accountId: bankAcc.id,
              debit: amount,
              credit: 0,
              memo: `Mutasi Bank masuk (${mutDate})`,
            },
            {
              accountId: revenueAcc.id,
              debit: 0,
              credit: amount,
              memo: mut.description,
            },
          ];
        }
      } else {
        lines = [
          {
            accountId: operationalAcc.id,
            debit: amount,
            credit: 0,
            memo: anomaly.title,
          },
          {
            accountId: bankAcc.id,
            debit: 0,
            credit: amount,
            memo: anomaly.title,
          },
        ];
      }
    } else {
      const metaAmt =
        typeof anomaly.metadata.amount === "number" && anomaly.metadata.amount > 0
          ? anomaly.metadata.amount
          : 100000;
      amount = Math.round(metaAmt * 100) / 100;
      lines = [
        {
          accountId: operationalAcc.id,
          debit: amount,
          credit: 0,
          memo: `Koreksi/penyesuaian Anomali: ${anomaly.title}`,
        },
        {
          accountId: bankAcc.id,
          debit: 0,
          credit: amount,
          memo: `Penyesuaian lawan Anomali: ${anomaly.title}`,
        },
      ];
    }

    const draft = await createDraftJournal(entityId, {
      periodId: openPeriod.id,
      entryDate,
      description,
      rationale: `Usulan penyesuaian untuk Anomali [${anomaly.anomalyClass}]: ${anomaly.description}`.slice(
        0,
        580,
      ),
      sourceType: "AGENT",
      sourceDocumentId: anomaly.relatedDocumentId,
      createdBy: actor,
      lines,
    });

    approval = await submitJournalForApproval(entityId, draft.id, {
      requestedBy: actor,
      rationale: `Ajukan Jurnal Koreksi untuk Anomali: ${anomaly.title}`,
      evidenceSummary: [
        {
          label: "Anomali",
          detail: `${anomaly.anomalyClass} (${anomaly.severity}) — ${anomaly.title}`,
          refId: anomaly.id,
        },
        {
          label: "Keterangan",
          detail: anomaly.description,
        },
      ],
    });
  }

  const updatedAnomaly = await withTransaction(async (client) => {
    const upd = await client.query<AnomalyRow>(
      `UPDATE anomalies
       SET status = 'CORRECTION_PROPOSED',
           proposed_correction_approval_id = $1
       WHERE id = $2 AND entity_id = $3
       RETURNING *`,
      [approval.id, anomalyId, entityId],
    );

    await writeAuditLog(client, {
      entityId,
      actor,
      action: "PROPOSE_ANOMALY_CORRECTION",
      targetType: "ANOMALY",
      targetId: anomalyId,
      rationale: `Usulan Jurnal Koreksi diajukan ke Gerbang Persetujuan (${approval.id})`,
      beforeState: { status: anomaly.status },
      afterState: {
        status: "CORRECTION_PROPOSED",
        approvalRequestId: approval.id,
      },
    });

    return mapAnomaly(upd.rows[0]);
  });

  return { anomaly: updatedAnomaly, approval };
}
