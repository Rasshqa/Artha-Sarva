import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { parseBankStatementBuffer } from "@/lib/bank-parser";
import { readSourceDocumentFile } from "@/lib/storage";
import { writeAuditLog } from "@/services/audit";
import {
  getSourceDocument,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import { LedgerError } from "@/services/ledger";
import type {
  BankMutation,
  BankMutationDirection,
  ReconciliationStatus,
  ReconciliationSummary,
  SourceDocument,
} from "@/types/domain";

interface BankMutationRow {
  id: string;
  entity_id: string;
  source_document_id: string | null;
  bank_name: string;
  mutation_date: Date | string;
  description: string;
  reference_no: string;
  direction: BankMutationDirection;
  amount: string | number;
  balance_after: string | number | null;
  reconciliation_status: ReconciliationStatus;
  matched_journal_entry_id: string | null;
  matched_journal_entry_number: string | null;
  reconciliation_note: string;
  created_at: Date | string;
}

interface CashJournalCandidateRow {
  journal_entry_id: string;
  entry_number: string;
  entry_date: Date | string;
  description: string;
  status: string;
  debit: string | number;
  credit: string | number;
}

function toIsoDate(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value).slice(0, 10);
}

function toIsoTimestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

function mapBankMutation(row: BankMutationRow): BankMutation {
  return {
    id: row.id,
    entityId: row.entity_id,
    sourceDocumentId: row.source_document_id,
    bankName: row.bank_name,
    mutationDate: toIsoDate(row.mutation_date),
    description: row.description,
    referenceNo: row.reference_no,
    direction: row.direction,
    amount: roundMoney(Number(row.amount)),
    balanceAfter:
      row.balance_after !== null ? roundMoney(Number(row.balance_after)) : null,
    reconciliationStatus: row.reconciliation_status,
    matchedJournalEntryId: row.matched_journal_entry_id,
    matchedJournalEntryNumber: row.matched_journal_entry_number,
    reconciliationNote: row.reconciliation_note,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function daysBetween(isoA: string, isoB: string): number {
  const a = new Date(`${isoA.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${isoB.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.abs(Math.round((a - b) / 86400000));
}

export async function listBankMutations(
  entityId: string,
): Promise<BankMutation[]> {
  await ensureDemoSeeded();
  const res = await query<BankMutationRow>(
    `SELECT bm.*, je.entry_number AS matched_journal_entry_number
     FROM bank_mutations bm
     LEFT JOIN journal_entries je ON je.id = bm.matched_journal_entry_id
     WHERE bm.entity_id = $1
     ORDER BY bm.mutation_date DESC, bm.created_at DESC`,
    [entityId],
  );
  return res.rows.map(mapBankMutation);
}

async function parseAndPersistBankStatement(
  entityId: string,
  sourceDocument: SourceDocument,
  buffer: Buffer,
  actor: string,
): Promise<{ sourceDocument: SourceDocument; mutations: BankMutation[] }> {
  let parsed: Awaited<ReturnType<typeof parseBankStatementBuffer>>;
  try {
    parsed = await parseBankStatementBuffer({
      buffer,
      fileName: sourceDocument.fileName,
      mimeType: sourceDocument.mimeType,
    });
  } catch (err) {
    await query(
      "UPDATE source_documents SET status = 'ERROR' WHERE id = $1 AND entity_id = $2",
      [sourceDocument.id, entityId],
    );
    throw new LedgerError(
      err instanceof Error ? err.message : "Gagal mem-parsing Mutasi Bank",
      400,
    );
  }

  const insertedIds: string[] = [];

  await withTransaction(async (client) => {
    for (const row of parsed.rows) {
      const ins = await client.query<{ id: string }>(
        `INSERT INTO bank_mutations (
           entity_id, source_document_id, bank_name, mutation_date,
           description, reference_no, direction, amount, balance_after,
           reconciliation_status, raw_row
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'UNMATCHED', $10::jsonb)
         RETURNING id`,
        [
          entityId,
          sourceDocument.id,
          row.bankName,
          row.mutationDate,
          row.description,
          row.referenceNo,
          row.direction,
          row.amount,
          row.balanceAfter,
          JSON.stringify(row.rawRow),
        ],
      );
      insertedIds.push(ins.rows[0].id);
    }

    await client.query(
      `UPDATE source_documents
       SET status = 'PARSED',
           extracted_data = $1::jsonb,
           confidence_score = 0.95
       WHERE id = $2 AND entity_id = $3`,
      [
        JSON.stringify({
          bankName: parsed.bankName,
          rowCount: parsed.rows.length,
        }),
        sourceDocument.id,
        entityId,
      ],
    );

    await writeAuditLog(client, {
      entityId,
      actor,
      action: "PARSE_BANK_STATEMENT",
      targetType: "SOURCE_DOCUMENT",
      targetId: sourceDocument.id,
      rationale: `Impor ${parsed.rows.length} baris Mutasi Bank (${parsed.bankName}) dari ${sourceDocument.fileName}`,
      beforeState: null,
      afterState: {
        bankName: parsed.bankName,
        importedCount: parsed.rows.length,
      },
    });
  });

  const mutationsRes = await query<BankMutationRow>(
    `SELECT bm.*, je.entry_number AS matched_journal_entry_number
     FROM bank_mutations bm
     LEFT JOIN journal_entries je ON je.id = bm.matched_journal_entry_id
     WHERE bm.entity_id = $1 AND bm.id = ANY($2::uuid[])
     ORDER BY bm.mutation_date DESC, bm.created_at DESC`,
    [entityId, insertedIds],
  );

  return {
    sourceDocument: {
      ...sourceDocument,
      status: "PARSED",
      confidenceScore: 0.95,
    },
    mutations: mutationsRes.rows.map(mapBankMutation),
  };
}

export async function parseExistingBankStatementDocument(
  entityId: string,
  documentId: string,
  actor = "Agen Pembukuan",
): Promise<{ sourceDocument: SourceDocument; mutations: BankMutation[] }> {
  await ensureDemoSeeded();

  const sourceDocument = await getSourceDocument(entityId, documentId);
  if (!sourceDocument) {
    throw new LedgerError("Dokumen Mutasi Bank tidak ditemukan", 404);
  }
  if (sourceDocument.documentType !== "BANK_STATEMENT") {
    throw new LedgerError(
      "Dokumen yang dipilih bukan bertipe BANK_STATEMENT",
      400,
    );
  }

  const buffer = await readSourceDocumentFile(
    sourceDocument.storagePath,
    sourceDocument.storageBackend,
  );
  return parseAndPersistBankStatement(entityId, sourceDocument, buffer, actor);
}

export async function parseBankStatement(
  entityId: string,
  input: {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    createdBy?: string;
    isSyntheticSample?: boolean;
  },
): Promise<{ sourceDocument: SourceDocument; mutations: BankMutation[] }> {
  await ensureDemoSeeded();

  const sourceDocument = await uploadAndExtractSourceDocument(entityId, {
    fileName: input.fileName,
    mimeType: input.mimeType,
    buffer: input.buffer,
    documentType: "BANK_STATEMENT",
    createdBy: input.createdBy ?? "Akuntan",
    isSyntheticSample: input.isSyntheticSample,
  });

  return parseAndPersistBankStatement(
    entityId,
    sourceDocument,
    input.buffer,
    input.createdBy ?? "Agen Pembukuan",
  );
}

export async function reconcileBankMutations(
  entityId: string,
  actor = "Agen Pembukuan",
): Promise<ReconciliationSummary> {
  await ensureDemoSeeded();

  const mutations = await listBankMutations(entityId);

  const candidatesRes = await query<CashJournalCandidateRow>(
    `SELECT je.id AS journal_entry_id,
            je.entry_number,
            je.entry_date,
            je.description,
            je.status,
            jl.debit,
            jl.credit
     FROM journal_entries je
     INNER JOIN journal_lines jl ON jl.journal_entry_id = je.id
     INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
     WHERE je.entity_id = $1
       AND je.status IN ('POSTED', 'DRAFT', 'PENDING_APPROVAL')
       AND coa.is_cash_or_bank = TRUE
     ORDER BY je.entry_date ASC, je.created_at ASC`,
    [entityId],
  );

  interface CashCandidate {
    journalEntryId: string;
    entryNumber: string;
    entryDate: string;
    description: string;
    status: string;
    direction: BankMutationDirection; // debit on cash/bank = CR inflow; credit on cash/bank = DB outflow
    amount: number;
  }

  const candidates: CashCandidate[] = candidatesRes.rows
    .map((r) => {
      const debit = roundMoney(Number(r.debit));
      const credit = roundMoney(Number(r.credit));
      if (debit > 0) {
        return {
          journalEntryId: r.journal_entry_id,
          entryNumber: r.entry_number,
          entryDate: toIsoDate(r.entry_date),
          description: r.description,
          status: r.status,
          direction: "CR" as const,
          amount: debit,
        };
      }
      return {
        journalEntryId: r.journal_entry_id,
        entryNumber: r.entry_number,
        entryDate: toIsoDate(r.entry_date),
        description: r.description,
        status: r.status,
        direction: "DB" as const,
        amount: credit,
      };
    })
    .filter((c) => c.amount > 0);

  const usedCandidateIndexes = new Set<number>();
  const decisions = new Map<
    string,
    {
      status: ReconciliationStatus;
      matchedJournalEntryId: string | null;
      note: string;
    }
  >();

  // Pass 1: exact matches (same direction, amount within Rp 1, date within 3 days)
  for (const mut of mutations) {
    let bestIdx = -1;
    let bestDayDiff = 999;

    for (let i = 0; i < candidates.length; i++) {
      if (usedCandidateIndexes.has(i)) continue;
      const cand = candidates[i];
      if (cand.direction !== mut.direction) continue;
      if (Math.abs(cand.amount - mut.amount) > 1) continue;
      const dayDiff = daysBetween(cand.entryDate, mut.mutationDate);
      if (dayDiff <= 3 && dayDiff < bestDayDiff) {
        bestDayDiff = dayDiff;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      usedCandidateIndexes.add(bestIdx);
      const cand = candidates[bestIdx];
      const statusLabel =
        cand.status === "POSTED" ? "Jurnal Terposting" : "Draf Jurnal";
      decisions.set(mut.id, {
        status: "MATCHED",
        matchedJournalEntryId: cand.journalEntryId,
        note: `Cocok dengan ${statusLabel} ${cand.entryNumber} (${cand.entryDate})`,
      });
    }
  }

  // Pass 2: mismatched amount on same direction & nearby date (within 3 days & 25% diff)
  for (const mut of mutations) {
    if (decisions.has(mut.id)) continue;

    let bestIdx = -1;
    let bestAmountDiff = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      if (usedCandidateIndexes.has(i)) continue;
      const cand = candidates[i];
      if (cand.direction !== mut.direction) continue;
      const dayDiff = daysBetween(cand.entryDate, mut.mutationDate);
      if (dayDiff > 3) continue;
      const diff = Math.abs(cand.amount - mut.amount);
      const ratio = diff / Math.max(cand.amount, mut.amount);
      if (ratio <= 0.25 && diff < bestAmountDiff) {
        bestAmountDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      usedCandidateIndexes.add(bestIdx);
      const cand = candidates[bestIdx];
      const diff = roundMoney(mut.amount - cand.amount);
      const sign = diff > 0 ? "+" : "-";
      decisions.set(mut.id, {
        status: "MISMATCHED",
        matchedJournalEntryId: cand.journalEntryId,
        note: `Selisih nominal ${sign}Rp ${Math.abs(diff).toLocaleString("id-ID")} terhadap ${cand.entryNumber} (Buku Besar: Rp ${cand.amount.toLocaleString("id-ID")}, Bank: Rp ${mut.amount.toLocaleString("id-ID")})`,
      });
    } else {
      decisions.set(mut.id, {
        status: "UNMATCHED",
        matchedJournalEntryId: null,
        note: "Belum tercatat di Buku Besar atau Draf Jurnal",
      });
    }
  }

  await withTransaction(async (client) => {
    for (const mut of mutations) {
      const dec = decisions.get(mut.id);
      if (!dec) continue;
      await client.query(
        `UPDATE bank_mutations
         SET reconciliation_status = $1,
             matched_journal_entry_id = $2,
             reconciliation_note = $3
         WHERE id = $4 AND entity_id = $5`,
        [
          dec.status,
          dec.matchedJournalEntryId,
          dec.note,
          mut.id,
          entityId,
        ],
      );
    }

    const matched = Array.from(decisions.values()).filter(
      (d) => d.status === "MATCHED",
    ).length;
    const mismatched = Array.from(decisions.values()).filter(
      (d) => d.status === "MISMATCHED",
    ).length;
    const unmatched = Array.from(decisions.values()).filter(
      (d) => d.status === "UNMATCHED",
    ).length;

    await writeAuditLog(client, {
      entityId,
      actor,
      action: "RECONCILE_BANK_MUTATIONS",
      targetType: "RECONCILIATION",
      targetId: null,
      rationale: `Rekonsiliasi Bank selesai: ${matched} cocok, ${mismatched} selisih nominal, ${unmatched} belum tercatat`,
      beforeState: null,
      afterState: {
        total: mutations.length,
        matched,
        mismatched,
        unmatched,
      },
    });
  });

  const updated = await listBankMutations(entityId);
  return {
    total: updated.length,
    matched: updated.filter((m) => m.reconciliationStatus === "MATCHED").length,
    mismatched: updated.filter((m) => m.reconciliationStatus === "MISMATCHED")
      .length,
    unmatched: updated.filter((m) => m.reconciliationStatus === "UNMATCHED")
      .length,
    mutations: updated,
  };
}
