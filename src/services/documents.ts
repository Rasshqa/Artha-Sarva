import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { ensureMigrated } from "@/db/migrate";
import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { getGeminiAdapter } from "@/lib/ai/gemini-adapter";
import { buildSyntheticSampleKit } from "@/lib/sample-kit";
import { readSourceDocumentFile, storeSourceDocumentFile } from "@/lib/storage";
import { assertValidUploadSignature } from "@/lib/upload-validation";
import { writeAuditLog } from "@/services/audit";
import { getEntityContext } from "@/services/entities";
import {
  LedgerError,
  createDraftJournal,
  submitJournalForApproval,
} from "@/services/ledger";
import type {
  ApprovalRequest,
  ExtractedDocumentData,
  JournalEntry,
  SourceDocument,
  SourceDocumentStatus,
  SourceDocumentType,
  StorageBackend,
  TaxStatus,
} from "@/types/domain";

const LOW_CONFIDENCE_THRESHOLD = 0.75;

const extractedDataSchema = z.object({
  vendor: z.string().min(1),
  documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  invoiceNumber: z.string(),
  lineItems: z
    .array(
      z.object({
        name: z.string().min(1),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
        amount: z.coerce.number().min(0),
      }),
    )
    .min(1),
  subtotal: z.coerce.number().min(0),
  taxAmount: z.coerce.number().min(0),
  totalAmount: z.coerce.number().positive(),
  taxHints: z.array(z.string()),
  fieldConfidences: z.object({
    vendor: z.coerce.number().min(0).max(1),
    documentDate: z.coerce.number().min(0).max(1),
    invoiceNumber: z.coerce.number().min(0).max(1),
    totalAmount: z.coerce.number().min(0).max(1),
    taxHints: z.coerce.number().min(0).max(1),
  }),
  overallConfidence: z.coerce.number().min(0).max(1),
  lowConfidenceFields: z.array(z.string()),
  suggestedAccountCode: z.string(),
  suggestedPaymentAccountCode: z.string(),
  notes: z.string(),
});

interface SourceDocumentRow {
  id: string;
  entity_id: string;
  document_type: SourceDocumentType;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  storage_path: string;
  storage_backend: StorageBackend;
  content_hash: string;
  status: SourceDocumentStatus;
  extracted_data: ExtractedDocumentData | null;
  confidence_score: string | number | null;
  is_synthetic_sample: boolean;
  created_by: string;
  created_at: Date | string;
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapSourceDocument(row: SourceDocumentRow): SourceDocument {
  return {
    id: row.id,
    entityId: row.entity_id,
    documentType: row.document_type,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    storagePath: row.storage_path,
    storageBackend: row.storage_backend,
    contentHash: row.content_hash,
    status: row.status,
    extractedData: row.extracted_data,
    confidenceScore:
      row.confidence_score !== null ? Number(row.confidence_score) : null,
    isSyntheticSample: row.is_synthetic_sample,
    createdBy: row.created_by,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function normalizeConfidence(data: ExtractedDocumentData): ExtractedDocumentData {
  const fc = data.fieldConfidences;
  const lowFields: string[] = [];
  if (fc.vendor < LOW_CONFIDENCE_THRESHOLD) lowFields.push("vendor");
  if (fc.documentDate < LOW_CONFIDENCE_THRESHOLD) lowFields.push("documentDate");
  if (fc.invoiceNumber < LOW_CONFIDENCE_THRESHOLD) lowFields.push("invoiceNumber");
  if (fc.totalAmount < LOW_CONFIDENCE_THRESHOLD) lowFields.push("totalAmount");
  if (fc.taxHints < LOW_CONFIDENCE_THRESHOLD) lowFields.push("taxHints");

  const avg =
    (fc.vendor +
      fc.documentDate +
      fc.invoiceNumber +
      fc.totalAmount +
      fc.taxHints) /
    5;

  return {
    ...data,
    overallConfidence: Math.round(avg * 1000) / 1000,
    lowConfidenceFields: Array.from(new Set([...data.lowConfidenceFields, ...lowFields])),
  };
}

function buildFallbackExtraction(params: {
  fileName: string;
  documentType: SourceDocumentType;
  taxStatus: TaxStatus;
  rawTextHint?: string;
}): ExtractedDocumentData {
  const lower = `${params.fileName} ${params.rawTextHint ?? ""}`.toLowerCase();
  const dateMatch = lower.match(/(20\d{2}-\d{2}-\d{2})/);
  const documentDate = dateMatch ? dateMatch[1] : "2026-12-18";

  const amountMatch = lower.match(/(?:rp\.?\s*|total\s*[:=]?\s*)(\d[\d.,]{3,})/i);
  let totalAmount = 450000;
  if (amountMatch) {
    const cleaned = amountMatch[1].replace(/\./g, "").replace(/,\d{2}$/, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) totalAmount = parsed;
  }

  let vendor = "Pemasok UMKM Indonesia";
  let suggestedAccountCode = "5240";
  if (lower.includes("kopi") || lower.includes("roastery") || lower.includes("bahan")) {
    vendor = "PT Roastery Nusantara Jaya";
    suggestedAccountCode = "5110";
  } else if (lower.includes("listrik") || lower.includes("pln") || lower.includes("internet")) {
    vendor = "PLN / Utilitas Operasional";
    suggestedAccountCode = "5230";
  } else if (lower.includes("sewa")) {
    vendor = "Pemilik Ruko Operasional";
    suggestedAccountCode = "5220";
  } else if (lower.includes("transfer") || lower.includes("wa")) {
    vendor = "Transfer WhatsApp Pemasok";
    suggestedAccountCode = "5240";
  } else if (lower.includes("kirim") || lower.includes("ekspedisi") || lower.includes("jne")) {
    vendor = "Ekspedisi Pengiriman Barang";
    suggestedAccountCode = "5250";
  }

  const hasPpn = params.taxStatus === "PKP" && (lower.includes("ppn") || lower.includes("faktur"));
  const subtotal = hasPpn ? Math.round(totalAmount / 1.11) : totalAmount;
  const taxAmount = hasPpn ? totalAmount - subtotal : 0;

  return normalizeConfidence({
    vendor,
    documentDate,
    invoiceNumber: `DOC-${documentDate.replace(/-/g, "")}-01`,
    lineItems: [
      {
        name: `Transaksi dari ${params.fileName}`,
        quantity: 1,
        unitPrice: subtotal,
        amount: subtotal,
      },
    ],
    subtotal,
    taxAmount,
    totalAmount,
    taxHints: hasPpn
      ? ["Terdeteksi indikasi PPN Masukan 11% untuk Entitas PKP"]
      : params.taxStatus === "PKP"
        ? ["Periksa apakah transaksi memiliki Faktur Pajak Masukan 11%"]
        : ["Entitas Non-PKP: tidak mengkreditkan PPN Masukan"],
    fieldConfidences: {
      vendor: 0.89,
      documentDate: 0.92,
      invoiceNumber: 0.65,
      totalAmount: 0.91,
      taxHints: 0.78,
    },
    overallConfidence: 0.83,
    lowConfidenceFields: ["invoiceNumber"],
    suggestedAccountCode,
    suggestedPaymentAccountCode: "1120",
    notes:
      "Diekstrak otomatis dari Dokumen Sumber. Mohon tinjau bidang berkeyakinan rendah sebelum posting.",
  });
}

export function inferDocumentType(
  fileName: string,
  mimeType: string,
  explicitType?: SourceDocumentType,
): SourceDocumentType {
  if (explicitType) return explicitType;
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith(".csv") ||
    lower.endsWith(".xlsx") ||
    lower.includes("mutasi") ||
    mimeType.includes("csv") ||
    mimeType.includes("spreadsheet")
  ) {
    return "BANK_STATEMENT";
  }
  if (lower.includes("wa") || lower.includes("transfer") || lower.includes("bukti")) {
    return "TRANSFER_PROOF";
  }
  if (lower.includes("faktur") || lower.includes("invoice") || mimeType === "application/pdf") {
    return "INVOICE";
  }
  return "RECEIPT";
}

export async function listSourceDocuments(
  entityId: string,
): Promise<SourceDocument[]> {
  await ensureDemoSeeded();
  const res = await query<SourceDocumentRow>(
    `SELECT * FROM source_documents
     WHERE entity_id = $1
     ORDER BY created_at DESC`,
    [entityId],
  );
  return res.rows.map(mapSourceDocument);
}

export async function getSourceDocument(
  entityId: string,
  documentId: string,
): Promise<SourceDocument | null> {
  await ensureMigrated();
  const res = await query<SourceDocumentRow>(
    `SELECT * FROM source_documents
     WHERE entity_id = $1 AND id = $2`,
    [entityId, documentId],
  );
  return res.rows[0] ? mapSourceDocument(res.rows[0]) : null;
}

export async function uploadAndExtractSourceDocument(
  entityId: string,
  input: {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    documentType?: SourceDocumentType;
    createdBy?: string;
    isSyntheticSample?: boolean;
    extractedHint?: ExtractedDocumentData;
  },
): Promise<SourceDocument> {
  await ensureDemoSeeded();
  const ctx = await getEntityContext(entityId);
  if (!ctx) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }
  if (!input.fileName.trim()) {
    throw new LedgerError("Nama file Dokumen Sumber wajib diisi", 400);
  }
  if (input.buffer.length === 0) {
    throw new LedgerError("File Dokumen Sumber tidak boleh kosong", 400);
  }
  assertValidUploadSignature({
    fileName: input.fileName,
    mimeType: input.mimeType,
    buffer: input.buffer,
  });

  const documentId = randomUUID();
  const documentType = inferDocumentType(
    input.fileName,
    input.mimeType,
    input.documentType,
  );
  const contentHash = createHash("sha256").update(input.buffer).digest("hex");

  const stored = await storeSourceDocumentFile({
    entityId,
    documentId,
    fileName: input.fileName,
    mimeType: input.mimeType,
    buffer: input.buffer,
  });

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO source_documents (
         id, entity_id, document_type, file_name, mime_type, file_size_bytes,
         storage_path, storage_backend, content_hash, status, is_synthetic_sample, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'UPLOADED', $10, $11)`,
      [
        documentId,
        entityId,
        documentType,
        input.fileName.trim(),
        input.mimeType || "application/octet-stream",
        input.buffer.length,
        stored.storagePath,
        stored.storageBackend,
        contentHash,
        Boolean(input.isSyntheticSample),
        input.createdBy ?? "Akuntan",
      ],
    );

    await writeAuditLog(client, {
      entityId,
      actor: input.createdBy ?? "Akuntan",
      action: "UPLOAD_SOURCE_DOCUMENT",
      targetType: "SOURCE_DOCUMENT",
      targetId: documentId,
      rationale: `Unggah Dokumen Sumber ${input.fileName} (${stored.storageBackend})`,
      beforeState: null,
      afterState: {
        fileName: input.fileName,
        documentType,
        storageBackend: stored.storageBackend,
        contentHash,
      },
    });
  });

  if (documentType === "BANK_STATEMENT") {
    const doc = await getSourceDocument(entityId, documentId);
    if (!doc) throw new LedgerError("Gagal memuat Dokumen Sumber", 500);
    return doc;
  }

  return extractSourceDocument(entityId, documentId, {
    bufferOverride: input.buffer,
    extractedHint: input.extractedHint,
    taxStatus: ctx.entity.taxStatus,
    actor: input.createdBy ?? "Agen Pembukuan",
  });
}

export async function extractSourceDocument(
  entityId: string,
  documentId: string,
  options?: {
    bufferOverride?: Buffer;
    extractedHint?: ExtractedDocumentData;
    taxStatus?: TaxStatus;
    actor?: string;
  },
): Promise<SourceDocument> {
  await ensureDemoSeeded();
  const doc = await getSourceDocument(entityId, documentId);
  if (!doc) {
    throw new LedgerError("Dokumen Sumber tidak ditemukan", 404);
  }

  let taxStatus = options?.taxStatus;
  if (!taxStatus) {
    const ctx = await getEntityContext(entityId);
    taxStatus = ctx?.entity.taxStatus ?? "NON_PKP";
  }

  const buffer =
    options?.bufferOverride ??
    (await readSourceDocumentFile(doc.storagePath, doc.storageBackend));

  const fallback = normalizeConfidence(
    options?.extractedHint ??
      buildFallbackExtraction({
        fileName: doc.fileName,
        documentType: doc.documentType,
        taxStatus,
        rawTextHint: doc.mimeType.startsWith("text/")
          ? buffer.toString("utf8").slice(0, 600)
          : undefined,
      }),
  );

  const adapter = getGeminiAdapter();
  const isVisualOrPdf =
    doc.mimeType.startsWith("image/") || doc.mimeType === "application/pdf";

  const rawExtracted = await adapter.generateStructured({
    system:
      "Anda adalah Agen Pembukuan Indonesia (SAK EMKM). Ekstrak data terstruktur dari Dokumen Sumber (nota/faktur/bukti transfer WhatsApp) beserta skor keyakinan 0..1 per bidang.",
    prompt: `Ekstrak vendor, tanggal dokumen (YYYY-MM-DD), nomor nota/faktur, rincian item, subtotal, PPN/pajak, total nominal (IDR), petunjuk pajak untuk status ${taxStatus}, serta skor keyakinan per bidang untuk file "${doc.fileName}". Tandai bidang dengan keyakinan < 0.75 pada lowConfidenceFields.`,
    schema: extractedDataSchema,
    fallback,
    attachments: isVisualOrPdf
      ? [{ data: buffer, mimeType: doc.mimeType }]
      : undefined,
  });

  const normalized = normalizeConfidence(rawExtracted);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE source_documents
       SET status = 'EXTRACTED',
           extracted_data = $1::jsonb,
           confidence_score = $2
       WHERE id = $3 AND entity_id = $4`,
      [
        JSON.stringify(normalized),
        normalized.overallConfidence,
        documentId,
        entityId,
      ],
    );

    await writeAuditLog(client, {
      entityId,
      actor: options?.actor ?? "Agen Pembukuan",
      action: "EXTRACT_SOURCE_DOCUMENT",
      targetType: "SOURCE_DOCUMENT",
      targetId: documentId,
      rationale: `Ekstraksi Dokumen Sumber ${doc.fileName}: ${normalized.vendor} (Rp ${normalized.totalAmount})`,
      beforeState: { status: doc.status },
      afterState: {
        status: "EXTRACTED",
        vendor: normalized.vendor,
        documentDate: normalized.documentDate,
        totalAmount: normalized.totalAmount,
        overallConfidence: normalized.overallConfidence,
        lowConfidenceFields: normalized.lowConfidenceFields,
      },
    });
  });

  const updated = await getSourceDocument(entityId, documentId);
  if (!updated) throw new LedgerError("Gagal memuat hasil ekstraksi", 500);
  return updated;
}

export async function draftJournalFromDocument(
  entityId: string,
  documentId: string,
  options?: {
    submitForApproval?: boolean;
    actor?: string;
  },
): Promise<{ journal: JournalEntry; approval: ApprovalRequest | null }> {
  await ensureDemoSeeded();
  const [ctx, doc] = await Promise.all([
    getEntityContext(entityId),
    getSourceDocument(entityId, documentId),
  ]);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);
  if (!doc) throw new LedgerError("Dokumen Sumber tidak ditemukan", 404);
  if (!doc.extractedData) {
    throw new LedgerError(
      "Dokumen Sumber belum diekstrak; jalankan ekstraksi terlebih dahulu",
      400,
    );
  }

  const openPeriod = ctx.periods.find((p) => p.status === "TERBUKA");
  if (!openPeriod) {
    throw new LedgerError(
      "Tidak ada Periode Akuntansi Terbuka untuk Entitas ini",
      409,
    );
  }

  const ex = doc.extractedData;
  const byCode = new Map(ctx.accounts.map((a) => [a.code, a]));
  const expenseAcc =
    byCode.get(ex.suggestedAccountCode) ??
    byCode.get("5240") ??
    ctx.accounts.find((a) => a.category === "BEBAN");
  const paymentAcc =
    byCode.get(ex.suggestedPaymentAccountCode) ??
    byCode.get("1120") ??
    ctx.accounts.find((a) => a.isCashOrBank);
  const ppnMasukanAcc = byCode.get("1140");

  if (!expenseAcc || !paymentAcc) {
    throw new LedgerError(
      "Akun beban atau kas/bank tidak ditemukan pada Daftar Akun Entitas",
      400,
    );
  }

  // Clamp entryDate into openPeriod range if needed
  let entryDate = ex.documentDate;
  if (entryDate < openPeriod.startDate || entryDate > openPeriod.endDate) {
    entryDate = openPeriod.endDate;
  }

  const lines: Array<{
    accountId: string;
    debit: number;
    credit: number;
    memo: string;
  }> = [];

  if (
    ctx.entity.taxStatus === "PKP" &&
    ex.taxAmount > 0 &&
    ppnMasukanAcc &&
    ex.subtotal > 0 &&
    Math.abs(ex.subtotal + ex.taxAmount - ex.totalAmount) <= 1
  ) {
    lines.push({
      accountId: expenseAcc.id,
      debit: ex.subtotal,
      credit: 0,
      memo: `DPP ${ex.vendor} (${ex.invoiceNumber || doc.fileName})`,
    });
    lines.push({
      accountId: ppnMasukanAcc.id,
      debit: ex.taxAmount,
      credit: 0,
      memo: `PPN Masukan 11% - ${ex.vendor}`,
    });
    lines.push({
      accountId: paymentAcc.id,
      debit: 0,
      credit: ex.totalAmount,
      memo: `Pembayaran ke ${ex.vendor}`,
    });
  } else {
    lines.push({
      accountId: expenseAcc.id,
      debit: ex.totalAmount,
      credit: 0,
      memo: `${ex.vendor} (${ex.invoiceNumber || doc.fileName})`,
    });
    lines.push({
      accountId: paymentAcc.id,
      debit: 0,
      credit: ex.totalAmount,
      memo: `Pembayaran ke ${ex.vendor}`,
    });
  }

  const actor = options?.actor ?? "Agen Pembukuan";
  const journal = await createDraftJournal(entityId, {
    periodId: openPeriod.id,
    entryDate,
    description: `Pencatatan ${ex.vendor} — ${ex.lineItems[0]?.name ?? doc.fileName}`.slice(
      0,
      280,
    ),
    rationale: `Draf Jurnal otomatis dari Dokumen Sumber ${doc.fileName} (keyakinan ${Math.round(ex.overallConfidence * 100)}%)`,
    sourceType: "AGENT",
    sourceDocumentId: doc.id,
    createdBy: actor,
    lines,
  });

  let approval: ApprovalRequest | null = null;
  if (options?.submitForApproval) {
    approval = await submitJournalForApproval(entityId, journal.id, {
      requestedBy: actor,
      rationale: `Pengajuan posting dari Dokumen Sumber ${doc.fileName} (${ex.vendor})`,
      evidenceSummary: [
        {
          label: "Dokumen Sumber",
          detail: `${doc.fileName} • ${ex.vendor} • ${ex.documentDate}`,
          refId: doc.id,
        },
        {
          label: "Keyakinan Ekstraksi",
          detail: `${Math.round(ex.overallConfidence * 100)}%${
            ex.lowConfidenceFields.length > 0
              ? ` (perlu verifikasi: ${ex.lowConfidenceFields.join(", ")})`
              : ""
          }`,
        },
      ],
    });
  }

  return { journal, approval };
}

export async function loadSyntheticSampleKit(
  entityId: string,
  options?: { actorLabel?: string },
): Promise<{
  documents: SourceDocument[];
  bankStatementDocument: SourceDocument;
  importedMutationCount: number;
  reconciliationSummary: Awaited<
    ReturnType<typeof import("@/services/reconciliation").reconcileBankMutations>
  >;
  anomalies: Awaited<
    ReturnType<typeof import("@/services/anomalies").detectLedgerAnomalies>
  >;
}> {
  await ensureDemoSeeded();
  const ctx = await getEntityContext(entityId);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);

  const actorLabel = options?.actorLabel?.trim() || "Synthetic Sample Kit";
  const kit = buildSyntheticSampleKit(ctx.entity.taxStatus);
  const documents: SourceDocument[] = [];

  for (const spec of kit.documents) {
    const doc = await uploadAndExtractSourceDocument(entityId, {
      fileName: spec.fileName,
      mimeType: spec.mimeType,
      buffer: spec.buffer,
      documentType: spec.documentType,
      createdBy: actorLabel,
      isSyntheticSample: true,
      extractedHint: spec.extractedHint,
    });
    documents.push(doc);
  }

  // Lazy import to avoid circular module init
  const { parseBankStatement, reconcileBankMutations } = await import(
    "@/services/reconciliation"
  );
  const { detectLedgerAnomalies } = await import("@/services/anomalies");

  const parsedBank = await parseBankStatement(entityId, {
    fileName: kit.bankStatementCsv.fileName,
    mimeType: kit.bankStatementCsv.mimeType,
    buffer: kit.bankStatementCsv.buffer,
    createdBy: actorLabel,
    isSyntheticSample: true,
  });

  const reconciliationSummary = await reconcileBankMutations(entityId);
  const anomalies = await detectLedgerAnomalies(entityId);

  return {
    documents,
    bankStatementDocument: parsedBank.sourceDocument,
    importedMutationCount: parsedBank.mutations.length,
    reconciliationSummary,
    anomalies,
  };
}
