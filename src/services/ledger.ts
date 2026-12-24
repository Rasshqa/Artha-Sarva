import type { PoolClient } from "pg";
import { z } from "zod";
import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { writeAuditLog } from "@/services/audit";
import type {
  AccountCategory,
  AccountingPeriod,
  AccountingPeriodStatus,
  ApprovalEvidenceItem,
  ApprovalRequest,
  ApprovalRequestStatus,
  ApprovalRequestType,
  JournalEntry,
  JournalEntryStatus,
  JournalLine,
  JournalSourceType,
} from "@/types/domain";

export class LedgerError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "LedgerError";
    this.statusCode = statusCode;
  }
}

export const journalLineInputSchema = z.object({
  accountId: z.string().uuid("Akun tidak valid"),
  debit: z.coerce.number().min(0, "Debit tidak boleh negatif").default(0),
  credit: z.coerce.number().min(0, "Kredit tidak boleh negatif").default(0),
  memo: z.string().trim().max(300).optional().default(""),
});

export const createDraftJournalSchema = z.object({
  periodId: z.string().uuid("Periode Akuntansi tidak valid"),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi jurnal minimal 3 karakter")
    .max(300, "Deskripsi jurnal maksimal 300 karakter"),
  rationale: z.string().trim().max(600).optional().default(""),
  sourceType: z.enum(["MANUAL", "AGENT"]).optional().default("MANUAL"),
  sourceDocumentId: z.string().uuid().nullable().optional(),
  createdBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  lines: z
    .array(journalLineInputSchema)
    .min(2, "Jurnal wajib memiliki minimal 2 baris (Debit dan Kredit)"),
});

export const updateDraftJournalSchema = z.object({
  periodId: z.string().uuid("Periode Akuntansi tidak valid").optional(),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi jurnal minimal 3 karakter")
    .max(300, "Deskripsi jurnal maksimal 300 karakter"),
  rationale: z.string().trim().max(600).optional().default(""),
  updatedBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  lines: z
    .array(journalLineInputSchema)
    .min(2, "Jurnal wajib memiliki minimal 2 baris (Debit dan Kredit)"),
});

export const submitApprovalSchema = z.object({
  requestedBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  rationale: z.string().trim().max(600).optional(),
  evidenceSummary: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        detail: z.string().trim().min(1),
        refId: z.string().optional(),
      }),
    )
    .optional(),
});

export const requestCorrectionSchema = z.object({
  periodId: z.string().uuid("Periode Akuntansi tidak valid").optional(),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi Jurnal Koreksi minimal 3 karakter")
    .max(300),
  rationale: z
    .string()
    .trim()
    .min(5, "Alasan Jurnal Koreksi wajib diisi (minimal 5 karakter)")
    .max(600),
  requestedBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  lines: z
    .array(journalLineInputSchema)
    .min(2, "Jurnal Koreksi wajib memiliki minimal 2 baris"),
});

export const requestClosePeriodSchema = z.object({
  requestedBy: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  rationale: z
    .string()
    .trim()
    .min(5, "Alasan Tutup Buku wajib diisi (minimal 5 karakter)")
    .max(600),
});

export const decideApprovalSchema = z.object({
  decision: z.enum(["APPROVE", "EDIT_AND_APPROVE", "REJECT"]),
  actor: z.string().trim().min(1).max(140).optional().default("Akuntan"),
  reason: z.string().trim().max(600).optional().default(""),
  editedJournal: z
    .object({
      entryDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
        .optional(),
      description: z.string().trim().min(3).max(300),
      rationale: z.string().trim().max(600).optional().default(""),
      lines: z
        .array(journalLineInputSchema)
        .min(2, "Jurnal wajib memiliki minimal 2 baris"),
    })
    .optional(),
});

export type CreateDraftJournalInput = z.input<typeof createDraftJournalSchema>;
export type UpdateDraftJournalInput = z.input<typeof updateDraftJournalSchema>;
export type SubmitApprovalInput = z.input<typeof submitApprovalSchema>;
export type RequestCorrectionInput = z.input<typeof requestCorrectionSchema>;
export type RequestClosePeriodInput = z.input<typeof requestClosePeriodSchema>;
export type DecideApprovalInput = z.input<typeof decideApprovalSchema>;

interface JournalEntryRow {
  id: string;
  entity_id: string;
  period_id: string;
  period_label: string;
  entry_number: string;
  entry_date: Date | string;
  description: string;
  status: JournalEntryStatus;
  source_type: JournalSourceType;
  source_document_id: string | null;
  reverses_entry_id: string | null;
  reverses_entry_number: string | null;
  rationale: string;
  created_by: string;
  posted_at: Date | string | null;
  posted_by: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface JournalLineRow {
  id: string;
  journal_entry_id: string;
  entity_id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  account_category: AccountCategory;
  line_no: number;
  debit: string | number;
  credit: string | number;
  memo: string;
}

interface PeriodRow {
  id: string;
  entity_id: string;
  label: string;
  start_date: Date | string;
  end_date: Date | string;
  status: AccountingPeriodStatus;
  closed_at: Date | string | null;
}

interface ApprovalRow {
  id: string;
  entity_id: string;
  request_type: ApprovalRequestType;
  status: ApprovalRequestStatus;
  target_journal_entry_id: string | null;
  target_period_id: string | null;
  requested_by: string;
  rationale: string;
  evidence_summary: ApprovalEvidenceItem[] | null;
  before_state: Record<string, unknown> | null;
  proposed_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  decision_by: string | null;
  decision_reason: string | null;
  decided_at: Date | string | null;
  created_at: Date | string;
}

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function toIsoTimestamp(value: Date | string | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapPeriod(row: PeriodRow): AccountingPeriod {
  return {
    id: row.id,
    entityId: row.entity_id,
    label: row.label,
    startDate: toIsoDate(row.start_date),
    endDate: toIsoDate(row.end_date),
    status: row.status,
    closedAt: toIsoTimestamp(row.closed_at),
  };
}

function mapJournalLine(row: JournalLineRow): JournalLine {
  return {
    id: row.id,
    journalEntryId: row.journal_entry_id,
    entityId: row.entity_id,
    accountId: row.account_id,
    accountCode: row.account_code,
    accountName: row.account_name,
    accountCategory: row.account_category,
    lineNo: row.line_no,
    debit: roundMoney(Number(row.debit)),
    credit: roundMoney(Number(row.credit)),
    memo: row.memo,
  };
}

function mapJournalEntry(
  row: JournalEntryRow,
  lines: JournalLine[],
): JournalEntry {
  const totalDebit = roundMoney(lines.reduce((sum, l) => sum + l.debit, 0));
  const totalCredit = roundMoney(lines.reduce((sum, l) => sum + l.credit, 0));
  return {
    id: row.id,
    entityId: row.entity_id,
    periodId: row.period_id,
    periodLabel: row.period_label,
    entryNumber: row.entry_number,
    entryDate: toIsoDate(row.entry_date),
    description: row.description,
    status: row.status,
    sourceType: row.source_type,
    sourceDocumentId: row.source_document_id,
    reversesEntryId: row.reverses_entry_id,
    reversesEntryNumber: row.reverses_entry_number,
    rationale: row.rationale,
    createdBy: row.created_by,
    postedAt: toIsoTimestamp(row.posted_at),
    postedBy: row.posted_by,
    createdAt: toIsoTimestamp(row.created_at) ?? "",
    updatedAt: toIsoTimestamp(row.updated_at) ?? "",
    totalDebit,
    totalCredit,
    lines,
  };
}

function summarizeJournalForAudit(entry: JournalEntry): Record<string, unknown> {
  return {
    id: entry.id,
    entryNumber: entry.entryNumber,
    entryDate: entry.entryDate,
    description: entry.description,
    status: entry.status,
    sourceType: entry.sourceType,
    reversesEntryId: entry.reversesEntryId,
    totalDebit: entry.totalDebit,
    totalCredit: entry.totalCredit,
    lines: entry.lines.map((l) => ({
      accountCode: l.accountCode,
      accountName: l.accountName,
      debit: l.debit,
      credit: l.credit,
      memo: l.memo,
    })),
  };
}

function validateJournalLines(
  lines: Array<{ accountId: string; debit: number; credit: number; memo?: string }>,
): { totalDebit: number; totalCredit: number } {
  if (lines.length < 2) {
    throw new LedgerError(
      "Jurnal wajib memiliki minimal 2 baris (Debit dan Kredit)",
      400,
    );
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (let i = 0; i < lines.length; i++) {
    const debit = roundMoney(lines[i].debit);
    const credit = roundMoney(lines[i].credit);
    if (debit < 0 || credit < 0) {
      throw new LedgerError(`Baris ${i + 1}: nominal tidak boleh negatif`, 400);
    }
    const hasDebit = debit > 0;
    const hasCredit = credit > 0;
    if ((hasDebit && hasCredit) || (!hasDebit && !hasCredit)) {
      throw new LedgerError(
        `Baris ${i + 1}: isi salah satu antara Debit atau Kredit dengan nilai > 0`,
        400,
      );
    }
    totalDebit = roundMoney(totalDebit + debit);
    totalCredit = roundMoney(totalCredit + credit);
  }

  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new LedgerError(
      `Jurnal tidak seimbang: Total Debit (${totalDebit}) ≠ Total Kredit (${totalCredit})`,
      400,
    );
  }

  return { totalDebit, totalCredit };
}

async function assertAccountsBelongToEntity(
  client: PoolClient,
  entityId: string,
  accountIds: string[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(accountIds));
  const res = await client.query<{ id: string }>(
    `SELECT id FROM chart_of_accounts
     WHERE entity_id = $1 AND id = ANY($2::uuid[])`,
    [entityId, uniqueIds],
  );
  if (res.rows.length !== uniqueIds.length) {
    throw new LedgerError(
      "Satu atau lebih akun tidak ditemukan pada Daftar Akun Entitas aktif",
      400,
    );
  }
}

async function assertPeriodOpenAndInRange(
  client: PoolClient,
  entityId: string,
  periodId: string,
  entryDate: string,
): Promise<AccountingPeriod> {
  const res = await client.query<PeriodRow>(
    `SELECT id, entity_id, label, start_date, end_date, status, closed_at
     FROM accounting_periods
     WHERE id = $1 AND entity_id = $2`,
    [periodId, entityId],
  );
  const row = res.rows[0];
  if (!row) {
    throw new LedgerError("Periode Akuntansi tidak ditemukan", 404);
  }
  const period = mapPeriod(row);
  if (period.status !== "TERBUKA") {
    throw new LedgerError(
      `Periode Akuntansi "${period.label}" sudah Tutup Buku; pencatatan atau posting ditolak`,
      409,
    );
  }
  if (entryDate < period.startDate || entryDate > period.endDate) {
    throw new LedgerError(
      `Tanggal jurnal (${entryDate}) di luar rentang Periode Akuntansi ${period.label} (${period.startDate} s.d. ${period.endDate})`,
      400,
    );
  }
  return period;
}

async function generateEntryNumber(
  client: PoolClient,
  entityId: string,
  entryDate: string,
  prefix: "JRN" | "KOR",
): Promise<string> {
  const yyyymm = entryDate.slice(0, 7).replace("-", "");
  const likePattern = `${prefix}-${yyyymm}-%`;
  const res = await client.query<{ max_num: string | null }>(
    `SELECT MAX(entry_number) AS max_num
     FROM journal_entries
     WHERE entity_id = $1 AND entry_number LIKE $2`,
    [entityId, likePattern],
  );
  const maxNum = res.rows[0]?.max_num;
  const lastSeq = maxNum ? Number(maxNum.split("-").pop() ?? "0") : 0;
  const nextSeq = String(lastSeq + 1).padStart(4, "0");
  return `${prefix}-${yyyymm}-${nextSeq}`;
}

async function hydrateJournalEntries(
  clientOrPool: PoolClient | null,
  rows: JournalEntryRow[],
): Promise<JournalEntry[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const lineSql = `
    SELECT jl.id, jl.journal_entry_id, jl.entity_id, jl.account_id,
           coa.code AS account_code, coa.name AS account_name,
           coa.category AS account_category,
           jl.line_no, jl.debit, jl.credit, jl.memo
    FROM journal_lines jl
    INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
    WHERE jl.journal_entry_id = ANY($1::uuid[])
    ORDER BY jl.journal_entry_id, jl.line_no ASC
  `;
  const linesRes = clientOrPool
    ? await clientOrPool.query<JournalLineRow>(lineSql, [ids])
    : await query<JournalLineRow>(lineSql, [ids]);

  const linesByEntry = new Map<string, JournalLine[]>();
  for (const row of linesRes.rows) {
    const mapped = mapJournalLine(row);
    const list = linesByEntry.get(mapped.journalEntryId) ?? [];
    list.push(mapped);
    linesByEntry.set(mapped.journalEntryId, list);
  }

  return rows.map((row) =>
    mapJournalEntry(row, linesByEntry.get(row.id) ?? []),
  );
}

async function fetchJournalEntryById(
  client: PoolClient | null,
  entityId: string,
  journalId: string,
): Promise<JournalEntry | null> {
  const sql = `
    SELECT je.id, je.entity_id, je.period_id, ap.label AS period_label,
           je.entry_number, je.entry_date, je.description, je.status,
           je.source_type, je.source_document_id, je.reverses_entry_id,
           rev.entry_number AS reverses_entry_number,
           je.rationale, je.created_by, je.posted_at, je.posted_by,
           je.created_at, je.updated_at
    FROM journal_entries je
    INNER JOIN accounting_periods ap ON ap.id = je.period_id
    LEFT JOIN journal_entries rev ON rev.id = je.reverses_entry_id
    WHERE je.entity_id = $1 AND je.id = $2
  `;
  const res = client
    ? await client.query<JournalEntryRow>(sql, [entityId, journalId])
    : await query<JournalEntryRow>(sql, [entityId, journalId]);
  if (res.rows.length === 0) return null;
  const [hydrated] = await hydrateJournalEntries(client, res.rows);
  return hydrated ?? null;
}

export async function listJournalEntries(
  entityId: string,
  status?: JournalEntryStatus,
): Promise<JournalEntry[]> {
  await ensureDemoSeeded();
  const params: unknown[] = [entityId];
  let whereStatus = "";
  if (status) {
    params.push(status);
    whereStatus = `AND je.status = $${params.length}`;
  }
  const res = await query<JournalEntryRow>(
    `SELECT je.id, je.entity_id, je.period_id, ap.label AS period_label,
            je.entry_number, je.entry_date, je.description, je.status,
            je.source_type, je.source_document_id, je.reverses_entry_id,
            rev.entry_number AS reverses_entry_number,
            je.rationale, je.created_by, je.posted_at, je.posted_by,
            je.created_at, je.updated_at
     FROM journal_entries je
     INNER JOIN accounting_periods ap ON ap.id = je.period_id
     LEFT JOIN journal_entries rev ON rev.id = je.reverses_entry_id
     WHERE je.entity_id = $1 ${whereStatus}
     ORDER BY je.entry_date DESC, je.created_at DESC, je.entry_number DESC`,
    params,
  );
  return hydrateJournalEntries(null, res.rows);
}

export async function getJournalEntry(
  entityId: string,
  journalId: string,
): Promise<JournalEntry | null> {
  await ensureDemoSeeded();
  return fetchJournalEntryById(null, entityId, journalId);
}

export async function createDraftJournal(
  entityId: string,
  input: CreateDraftJournalInput,
): Promise<JournalEntry> {
  await ensureDemoSeeded();
  const parsed = createDraftJournalSchema.parse(input);
  validateJournalLines(parsed.lines);

  return withTransaction(async (client) => {
    await assertPeriodOpenAndInRange(
      client,
      entityId,
      parsed.periodId,
      parsed.entryDate,
    );
    await assertAccountsBelongToEntity(
      client,
      entityId,
      parsed.lines.map((l) => l.accountId),
    );
    if (parsed.sourceDocumentId) {
      const docCheck = await client.query(
        `SELECT 1 FROM source_documents WHERE id = $1 AND entity_id = $2`,
        [parsed.sourceDocumentId, entityId],
      );
      if (docCheck.rows.length === 0) {
        throw new LedgerError(
          "Dokumen Sumber tidak ditemukan untuk Entitas ini",
          400,
        );
      }
    }

    const entryNumber = await generateEntryNumber(
      client,
      entityId,
      parsed.entryDate,
      "JRN",
    );

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (
         entity_id, period_id, entry_number, entry_date, description,
         status, source_type, source_document_id, rationale, created_by
       )
       VALUES ($1, $2, $3, $4, $5, 'DRAFT', $6, $7, $8, $9)
       RETURNING id`,
      [
        entityId,
        parsed.periodId,
        entryNumber,
        parsed.entryDate,
        parsed.description,
        parsed.sourceType,
        parsed.sourceDocumentId ?? null,
        parsed.rationale,
        parsed.createdBy,
      ],
    );
    const entryId = inserted.rows[0].id;

    for (let i = 0; i < parsed.lines.length; i++) {
      const line = parsed.lines[i];
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          entryId,
          entityId,
          line.accountId,
          i + 1,
          roundMoney(line.debit),
          roundMoney(line.credit),
          line.memo,
        ],
      );
    }

    const created = await fetchJournalEntryById(client, entityId, entryId);
    if (!created) {
      throw new LedgerError("Gagal memuat Draf Jurnal yang baru dibuat", 500);
    }

    await writeAuditLog(client, {
      entityId,
      actor: parsed.createdBy,
      action: "CREATE_DRAFT_JOURNAL",
      targetType: "JOURNAL_ENTRY",
      targetId: created.id,
      rationale: parsed.rationale || parsed.description,
      beforeState: null,
      afterState: summarizeJournalForAudit(created),
    });

    return created;
  });
}

export async function updateDraftJournal(
  entityId: string,
  journalId: string,
  input: UpdateDraftJournalInput,
): Promise<JournalEntry> {
  await ensureDemoSeeded();
  const parsed = updateDraftJournalSchema.parse(input);
  validateJournalLines(parsed.lines);

  return withTransaction(async (client) => {
    const existing = await fetchJournalEntryById(client, entityId, journalId);
    if (!existing) {
      throw new LedgerError("Jurnal tidak ditemukan", 404);
    }
    if (existing.status === "POSTED") {
      throw new LedgerError(
        "Jurnal Terposting bersifat permanen dan tidak dapat diubah; buat Jurnal Koreksi melalui Gerbang Persetujuan",
        409,
      );
    }
    if (existing.status !== "DRAFT") {
      throw new LedgerError(
        `Hanya Draf Jurnal berstatus DRAFT yang dapat diubah (status saat ini: ${existing.status})`,
        409,
      );
    }

    const targetPeriodId = parsed.periodId ?? existing.periodId;
    await assertPeriodOpenAndInRange(
      client,
      entityId,
      targetPeriodId,
      parsed.entryDate,
    );
    await assertAccountsBelongToEntity(
      client,
      entityId,
      parsed.lines.map((l) => l.accountId),
    );

    const beforeState = summarizeJournalForAudit(existing);

    await client.query(
      `UPDATE journal_entries
       SET period_id = $1, entry_date = $2, description = $3, rationale = $4
       WHERE id = $5 AND entity_id = $6`,
      [
        targetPeriodId,
        parsed.entryDate,
        parsed.description,
        parsed.rationale,
        journalId,
        entityId,
      ],
    );

    await client.query(
      "DELETE FROM journal_lines WHERE journal_entry_id = $1",
      [journalId],
    );

    for (let i = 0; i < parsed.lines.length; i++) {
      const line = parsed.lines[i];
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          journalId,
          entityId,
          line.accountId,
          i + 1,
          roundMoney(line.debit),
          roundMoney(line.credit),
          line.memo,
        ],
      );
    }

    const updated = await fetchJournalEntryById(client, entityId, journalId);
    if (!updated) {
      throw new LedgerError("Gagal memuat Draf Jurnal setelah pembaruan", 500);
    }

    await writeAuditLog(client, {
      entityId,
      actor: parsed.updatedBy,
      action: "UPDATE_DRAFT_JOURNAL",
      targetType: "JOURNAL_ENTRY",
      targetId: updated.id,
      rationale: parsed.rationale || parsed.description,
      beforeState,
      afterState: summarizeJournalForAudit(updated),
    });

    return updated;
  });
}

export async function deleteDraftJournal(
  entityId: string,
  journalId: string,
  actor = "Akuntan",
): Promise<void> {
  await ensureDemoSeeded();

  await withTransaction(async (client) => {
    const existing = await fetchJournalEntryById(client, entityId, journalId);
    if (!existing) {
      throw new LedgerError("Jurnal tidak ditemukan", 404);
    }
    if (existing.status === "POSTED") {
      throw new LedgerError(
        "Jurnal Terposting bersifat permanen dan tidak dapat dihapus; buat Jurnal Koreksi melalui Gerbang Persetujuan",
        409,
      );
    }
    if (existing.status !== "DRAFT") {
      throw new LedgerError(
        `Hanya Draf Jurnal berstatus DRAFT yang dapat dihapus (status saat ini: ${existing.status})`,
        409,
      );
    }

    const beforeState = summarizeJournalForAudit(existing);
    await client.query(
      "DELETE FROM journal_entries WHERE id = $1 AND entity_id = $2",
      [journalId, entityId],
    );

    await writeAuditLog(client, {
      entityId,
      actor,
      action: "DELETE_DRAFT_JOURNAL",
      targetType: "JOURNAL_ENTRY",
      targetId: journalId,
      rationale: `Penghapusan Draf Jurnal ${existing.entryNumber}`,
      beforeState,
      afterState: null,
    });
  });
}

export async function submitJournalForApproval(
  entityId: string,
  journalId: string,
  input: SubmitApprovalInput = {},
): Promise<ApprovalRequest> {
  await ensureDemoSeeded();
  const parsed = submitApprovalSchema.parse(input);

  const approvalId = await withTransaction(async (client) => {
    const entry = await fetchJournalEntryById(client, entityId, journalId);
    if (!entry) {
      throw new LedgerError("Draf Jurnal tidak ditemukan", 404);
    }
    if (entry.status !== "DRAFT") {
      throw new LedgerError(
        `Hanya Draf Jurnal berstatus DRAFT yang dapat diajukan ke Gerbang Persetujuan (status saat ini: ${entry.status})`,
        409,
      );
    }

    validateJournalLines(entry.lines);
    await assertPeriodOpenAndInRange(
      client,
      entityId,
      entry.periodId,
      entry.entryDate,
    );

    const beforeState = summarizeJournalForAudit(entry);

    await client.query(
      `UPDATE journal_entries
       SET status = 'PENDING_APPROVAL'
       WHERE id = $1 AND entity_id = $2`,
      [journalId, entityId],
    );

    const rationale =
      parsed.rationale && parsed.rationale.length > 0
        ? parsed.rationale
        : entry.rationale || `Pengajuan posting ${entry.entryNumber} ke Buku Besar`;

    const evidence: ApprovalEvidenceItem[] = parsed.evidenceSummary ?? [
      {
        label: "Draf Jurnal",
        detail: `${entry.entryNumber} • ${entry.entryDate} • ${entry.description}`,
        refId: entry.id,
      },
      {
        label: "Periode Akuntansi",
        detail: entry.periodLabel,
        refId: entry.periodId,
      },
    ];

    const proposedState = {
      ...beforeState,
      status: "POSTED",
    };

    const approvalRes = await client.query<{ id: string }>(
      `INSERT INTO approval_requests (
         entity_id, request_type, status, target_journal_entry_id,
         target_period_id, requested_by, rationale, evidence_summary,
         before_state, proposed_state
       )
       VALUES ($1, 'POST_JOURNAL', 'PENDING', $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb)
       RETURNING id`,
      [
        entityId,
        entry.id,
        entry.periodId,
        parsed.requestedBy,
        rationale,
        JSON.stringify(evidence),
        JSON.stringify(beforeState),
        JSON.stringify(proposedState),
      ],
    );
    const createdId = approvalRes.rows[0].id;

    await writeAuditLog(client, {
      entityId,
      actor: parsed.requestedBy,
      action: "SUBMIT_POST_JOURNAL_APPROVAL",
      targetType: "APPROVAL_REQUEST",
      targetId: createdId,
      rationale,
      beforeState,
      afterState: {
        approvalRequestId: createdId,
        requestType: "POST_JOURNAL",
        status: "PENDING",
        journalEntryId: entry.id,
        entryNumber: entry.entryNumber,
      },
    });

    return createdId;
  });

  const approval = await getApprovalRequest(entityId, approvalId);
  if (!approval) {
    throw new LedgerError("Gagal memuat pengajuan Gerbang Persetujuan", 500);
  }
  return approval;
}

export async function requestCorrectionJournal(
  entityId: string,
  originalJournalId: string,
  input: RequestCorrectionInput,
): Promise<ApprovalRequest> {
  await ensureDemoSeeded();
  const parsed = requestCorrectionSchema.parse(input);
  validateJournalLines(parsed.lines);

  const approvalId = await withTransaction(async (client) => {
    const original = await fetchJournalEntryById(
      client,
      entityId,
      originalJournalId,
    );
    if (!original) {
      throw new LedgerError("Jurnal Terposting asal tidak ditemukan", 404);
    }
    if (original.status !== "POSTED") {
      throw new LedgerError(
        "Jurnal Koreksi hanya dapat dibuat untuk Jurnal Terposting",
        409,
      );
    }

    const targetPeriodId = parsed.periodId ?? original.periodId;
    const period = await assertPeriodOpenAndInRange(
      client,
      entityId,
      targetPeriodId,
      parsed.entryDate,
    );
    await assertAccountsBelongToEntity(
      client,
      entityId,
      parsed.lines.map((l) => l.accountId),
    );

    const entryNumber = await generateEntryNumber(
      client,
      entityId,
      parsed.entryDate,
      "KOR",
    );

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (
         entity_id, period_id, entry_number, entry_date, description,
         status, source_type, reverses_entry_id, rationale, created_by
       )
       VALUES ($1, $2, $3, $4, $5, 'PENDING_APPROVAL', 'CORRECTION', $6, $7, $8)
       RETURNING id`,
      [
        entityId,
        targetPeriodId,
        entryNumber,
        parsed.entryDate,
        parsed.description,
        original.id,
        parsed.rationale,
        parsed.requestedBy,
      ],
    );
    const correctionEntryId = inserted.rows[0].id;

    for (let i = 0; i < parsed.lines.length; i++) {
      const line = parsed.lines[i];
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          correctionEntryId,
          entityId,
          line.accountId,
          i + 1,
          roundMoney(line.debit),
          roundMoney(line.credit),
          line.memo,
        ],
      );
    }

    const correctionEntry = await fetchJournalEntryById(
      client,
      entityId,
      correctionEntryId,
    );
    if (!correctionEntry) {
      throw new LedgerError("Gagal memuat Jurnal Koreksi", 500);
    }

    const beforeState = {
      originalEntry: summarizeJournalForAudit(original),
    };
    const proposedState = {
      correctionEntry: {
        ...summarizeJournalForAudit(correctionEntry),
        status: "POSTED",
      },
    };
    const evidence: ApprovalEvidenceItem[] = [
      {
        label: "Jurnal Terposting Asal",
        detail: `${original.entryNumber} (${original.entryDate}) — ${original.description}`,
        refId: original.id,
      },
      {
        label: "Periode Koreksi",
        detail: period.label,
        refId: period.id,
      },
    ];

    const approvalRes = await client.query<{ id: string }>(
      `INSERT INTO approval_requests (
         entity_id, request_type, status, target_journal_entry_id,
         target_period_id, requested_by, rationale, evidence_summary,
         before_state, proposed_state
       )
       VALUES ($1, 'CORRECTION_JOURNAL', 'PENDING', $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb)
       RETURNING id`,
      [
        entityId,
        correctionEntry.id,
        targetPeriodId,
        parsed.requestedBy,
        parsed.rationale,
        JSON.stringify(evidence),
        JSON.stringify(beforeState),
        JSON.stringify(proposedState),
      ],
    );
    const createdId = approvalRes.rows[0].id;

    await writeAuditLog(client, {
      entityId,
      actor: parsed.requestedBy,
      action: "SUBMIT_CORRECTION_JOURNAL_APPROVAL",
      targetType: "APPROVAL_REQUEST",
      targetId: createdId,
      rationale: parsed.rationale,
      beforeState,
      afterState: {
        approvalRequestId: createdId,
        requestType: "CORRECTION_JOURNAL",
        status: "PENDING",
        correctionEntryId: correctionEntry.id,
        correctionEntryNumber: correctionEntry.entryNumber,
        reversesEntryId: original.id,
        reversesEntryNumber: original.entryNumber,
      },
    });

    return createdId;
  });

  const approval = await getApprovalRequest(entityId, approvalId);
  if (!approval) {
    throw new LedgerError("Gagal memuat pengajuan Jurnal Koreksi", 500);
  }
  return approval;
}

export async function requestClosePeriod(
  entityId: string,
  periodId: string,
  input: RequestClosePeriodInput,
): Promise<ApprovalRequest> {
  await ensureDemoSeeded();
  const parsed = requestClosePeriodSchema.parse(input);

  const approvalId = await withTransaction(async (client) => {
    const periodRes = await client.query<PeriodRow>(
      `SELECT id, entity_id, label, start_date, end_date, status, closed_at
       FROM accounting_periods
       WHERE id = $1 AND entity_id = $2`,
      [periodId, entityId],
    );
    const row = periodRes.rows[0];
    if (!row) {
      throw new LedgerError("Periode Akuntansi tidak ditemukan", 404);
    }
    const period = mapPeriod(row);
    if (period.status === "TUTUP_BUKU") {
      throw new LedgerError(
        `Periode Akuntansi "${period.label}" sudah berstatus Tutup Buku`,
        409,
      );
    }

    const existingPending = await client.query<{ id: string }>(
      `SELECT id FROM approval_requests
       WHERE entity_id = $1
         AND target_period_id = $2
         AND request_type = 'CLOSE_PERIOD'
         AND status = 'PENDING'`,
      [entityId, periodId],
    );
    if (existingPending.rows.length > 0) {
      throw new LedgerError(
        `Sudah ada pengajuan Tutup Buku yang tertunda untuk periode "${period.label}"`,
        409,
      );
    }

    const statsRes = await client.query<{
      posted_count: string;
      draft_count: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'POSTED')::text AS posted_count,
         COUNT(*) FILTER (WHERE status IN ('DRAFT', 'PENDING_APPROVAL'))::text AS draft_count
       FROM journal_entries
       WHERE entity_id = $1 AND period_id = $2`,
      [entityId, periodId],
    );
    const postedCount = Number(statsRes.rows[0]?.posted_count ?? "0");
    const openDraftCount = Number(statsRes.rows[0]?.draft_count ?? "0");

    const beforeState = {
      periodId: period.id,
      label: period.label,
      status: period.status,
      postedJournalCount: postedCount,
      unpostedDraftCount: openDraftCount,
    };
    const proposedState = {
      periodId: period.id,
      label: period.label,
      status: "TUTUP_BUKU",
      effect: "Mengunci periode sehingga tidak ada Jurnal Terposting baru yang dapat dibukukan",
    };
    const evidence: ApprovalEvidenceItem[] = [
      {
        label: "Periode Akuntansi",
        detail: `${period.label} (${period.startDate} s.d. ${period.endDate})`,
        refId: period.id,
      },
      {
        label: "Ringkasan Jurnal Periode",
        detail: `${postedCount} Jurnal Terposting • ${openDraftCount} Draf/Tertunda`,
      },
    ];

    const approvalRes = await client.query<{ id: string }>(
      `INSERT INTO approval_requests (
         entity_id, request_type, status, target_period_id,
         requested_by, rationale, evidence_summary,
         before_state, proposed_state
       )
       VALUES ($1, 'CLOSE_PERIOD', 'PENDING', $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb)
       RETURNING id`,
      [
        entityId,
        period.id,
        parsed.requestedBy,
        parsed.rationale,
        JSON.stringify(evidence),
        JSON.stringify(beforeState),
        JSON.stringify(proposedState),
      ],
    );
    const createdId = approvalRes.rows[0].id;

    await writeAuditLog(client, {
      entityId,
      actor: parsed.requestedBy,
      action: "SUBMIT_CLOSE_PERIOD_APPROVAL",
      targetType: "APPROVAL_REQUEST",
      targetId: createdId,
      rationale: parsed.rationale,
      beforeState,
      afterState: {
        approvalRequestId: createdId,
        requestType: "CLOSE_PERIOD",
        status: "PENDING",
        periodId: period.id,
        periodLabel: period.label,
      },
    });

    return createdId;
  });

  const approval = await getApprovalRequest(entityId, approvalId);
  if (!approval) {
    throw new LedgerError("Gagal memuat pengajuan Tutup Buku", 500);
  }
  return approval;
}

async function hydrateApprovalRows(
  entityId: string,
  rows: ApprovalRow[],
): Promise<ApprovalRequest[]> {
  if (rows.length === 0) return [];

  const journalIds = Array.from(
    new Set(
      rows
        .map((r) => r.target_journal_entry_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const periodIds = Array.from(
    new Set(
      rows
        .map((r) => r.target_period_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const journalMap = new Map<string, JournalEntry>();
  if (journalIds.length > 0) {
    const jRes = await query<JournalEntryRow>(
      `SELECT je.id, je.entity_id, je.period_id, ap.label AS period_label,
              je.entry_number, je.entry_date, je.description, je.status,
              je.source_type, je.source_document_id, je.reverses_entry_id,
              rev.entry_number AS reverses_entry_number,
              je.rationale, je.created_by, je.posted_at, je.posted_by,
              je.created_at, je.updated_at
       FROM journal_entries je
       INNER JOIN accounting_periods ap ON ap.id = je.period_id
       LEFT JOIN journal_entries rev ON rev.id = je.reverses_entry_id
       WHERE je.entity_id = $1 AND je.id = ANY($2::uuid[])`,
      [entityId, journalIds],
    );
    const hydrated = await hydrateJournalEntries(null, jRes.rows);
    for (const entry of hydrated) {
      journalMap.set(entry.id, entry);
    }
  }

  const periodMap = new Map<string, AccountingPeriod>();
  if (periodIds.length > 0) {
    const pRes = await query<PeriodRow>(
      `SELECT id, entity_id, label, start_date, end_date, status, closed_at
       FROM accounting_periods
       WHERE entity_id = $1 AND id = ANY($2::uuid[])`,
      [entityId, periodIds],
    );
    for (const row of pRes.rows) {
      const mapped = mapPeriod(row);
      periodMap.set(mapped.id, mapped);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    entityId: row.entity_id,
    requestType: row.request_type,
    status: row.status,
    targetJournalEntryId: row.target_journal_entry_id,
    targetPeriodId: row.target_period_id,
    requestedBy: row.requested_by,
    rationale: row.rationale,
    evidenceSummary: Array.isArray(row.evidence_summary)
      ? row.evidence_summary
      : [],
    beforeState: row.before_state,
    proposedState: row.proposed_state ?? {},
    afterState: row.after_state,
    decisionBy: row.decision_by,
    decisionReason: row.decision_reason,
    decidedAt: toIsoTimestamp(row.decided_at),
    createdAt: toIsoTimestamp(row.created_at) ?? "",
    journalEntry: row.target_journal_entry_id
      ? (journalMap.get(row.target_journal_entry_id) ?? null)
      : null,
    period: row.target_period_id
      ? (periodMap.get(row.target_period_id) ?? null)
      : null,
  }));
}

export async function listApprovalRequests(
  entityId: string,
  status?: ApprovalRequestStatus,
): Promise<{ requests: ApprovalRequest[]; pendingCount: number }> {
  await ensureDemoSeeded();
  const params: unknown[] = [entityId];
  let statusClause = "";
  if (status) {
    params.push(status);
    statusClause = `AND status = $${params.length}`;
  }

  const [rowsRes, countRes] = await Promise.all([
    query<ApprovalRow>(
      `SELECT id, entity_id, request_type, status, target_journal_entry_id,
              target_period_id, requested_by, rationale, evidence_summary,
              before_state, proposed_state, after_state, decision_by,
              decision_reason, decided_at, created_at
       FROM approval_requests
       WHERE entity_id = $1 ${statusClause}
       ORDER BY
         CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END,
         created_at DESC`,
      params,
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM approval_requests
       WHERE entity_id = $1 AND status = 'PENDING'`,
      [entityId],
    ),
  ]);

  const requests = await hydrateApprovalRows(entityId, rowsRes.rows);
  return {
    requests,
    pendingCount: Number(countRes.rows[0]?.count ?? "0"),
  };
}

export async function getApprovalRequest(
  entityId: string,
  approvalId: string,
): Promise<ApprovalRequest | null> {
  await ensureDemoSeeded();
  const res = await query<ApprovalRow>(
    `SELECT id, entity_id, request_type, status, target_journal_entry_id,
            target_period_id, requested_by, rationale, evidence_summary,
            before_state, proposed_state, after_state, decision_by,
            decision_reason, decided_at, created_at
     FROM approval_requests
     WHERE entity_id = $1 AND id = $2`,
    [entityId, approvalId],
  );
  if (res.rows.length === 0) return null;
  const [hydrated] = await hydrateApprovalRows(entityId, res.rows);
  return hydrated ?? null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function syncAgentRunsForDecidedApproval(
  client: PoolClient,
  params: {
    entityId: string;
    approvalId: string;
    actor: string;
  },
): Promise<void> {
  const runsRes = await client.query<{
    id: string;
    pending_approval_ids: unknown;
    summary: string;
  }>(
    `SELECT id, pending_approval_ids, summary
     FROM agent_runs
     WHERE entity_id = $1
       AND status = 'AWAITING_APPROVAL'
       AND pending_approval_ids ? $2
     FOR UPDATE`,
    [params.entityId, params.approvalId],
  );

  for (const runRow of runsRes.rows) {
    const rawIds = Array.isArray(runRow.pending_approval_ids)
      ? runRow.pending_approval_ids
      : [];
    const approvalIds = rawIds.filter(
      (value): value is string =>
        typeof value === "string" && UUID_RE.test(value),
    );
    if (approvalIds.length === 0) continue;

    const statusesRes = await client.query<{
      id: string;
      status: ApprovalRequestStatus;
      request_type: ApprovalRequestType;
      decision_by: string | null;
      decision_reason: string | null;
    }>(
      `SELECT id, status, request_type, decision_by, decision_reason
       FROM approval_requests
       WHERE entity_id = $1 AND id = ANY($2::uuid[])`,
      [params.entityId, approvalIds],
    );

    if (statusesRes.rows.some((row) => row.status === "PENDING")) {
      continue;
    }

    let approvedCount = 0;
    let editedCount = 0;
    let rejectedCount = 0;
    const actors = new Set<string>();
    for (const row of statusesRes.rows) {
      if (row.status === "APPROVED") approvedCount += 1;
      else if (row.status === "EDITED_AND_APPROVED") editedCount += 1;
      else if (row.status === "REJECTED") rejectedCount += 1;
      if (row.decision_by?.trim()) {
        actors.add(row.decision_by.trim());
      }
    }

    const parts: string[] = [];
    if (approvedCount > 0) parts.push(`${approvedCount} disetujui`);
    if (editedCount > 0) parts.push(`${editedCount} diubah & disetujui`);
    if (rejectedCount > 0) parts.push(`${rejectedCount} ditolak`);
    const actorClause =
      actors.size > 0 ? ` (diputuskan oleh ${[...actors].join(", ")})` : "";
    const outcomeSummary =
      parts.length > 0
        ? `Hasil Gerbang Persetujuan: ${parts.join(", ")}${actorClause}.`
        : "Hasil Gerbang Persetujuan: seluruh pengajuan terkait telah selesai diproses.";

    const updated = await client.query<{ id: string }>(
      `UPDATE agent_runs
       SET status = 'COMPLETED',
           summary = CASE
             WHEN length(trim(summary)) > 0 THEN summary || E'\\n' || $1
             ELSE $1
           END,
           hitl_outcome_summary = $1,
           hitl_synced_at = now(),
           completed_at = COALESCE(completed_at, now())
       WHERE id = $2
         AND entity_id = $3
         AND status = 'AWAITING_APPROVAL'
       RETURNING id`,
      [outcomeSummary, runRow.id, params.entityId],
    );

    if (updated.rows.length > 0) {
      await writeAuditLog(client, {
        entityId: params.entityId,
        actor: params.actor,
        action: "SYNC_AGENT_RUN_COMPLETED",
        targetType: "AGENT_RUN",
        targetId: runRow.id,
        rationale: outcomeSummary,
        beforeState: {
          status: "AWAITING_APPROVAL",
          pendingApprovalIds: approvalIds,
        },
        afterState: {
          status: "COMPLETED",
          approvedCount,
          editedCount,
          rejectedCount,
          decisions: statusesRes.rows.map((r) => ({
            approvalId: r.id,
            requestType: r.request_type,
            status: r.status,
            decisionBy: r.decision_by,
            decisionReason: r.decision_reason,
          })),
        },
      });
    }
  }

  // Also append an idempotent decision outcome update to any originating Percakapan Agen thread.
  const convRes = await client.query<{
    id: string;
    owner_scope: string;
  }>(
    `SELECT DISTINCT c.id, c.owner_scope
     FROM agent_conversations c
     JOIN agent_messages m ON m.conversation_id = c.id
     LEFT JOIN agent_runs r ON r.id = m.agent_run_id AND r.entity_id = c.entity_id
     WHERE c.entity_id = $1
       AND (
         m.approval_request_ids ? $2
         OR (r.id IS NOT NULL AND r.pending_approval_ids ? $2)
       )`,
    [params.entityId, params.approvalId],
  );
  if (convRes.rows.length === 0) return;

  const decidedRes = await client.query<{
    id: string;
    request_type: ApprovalRequestType;
    status: ApprovalRequestStatus;
    decision_by: string | null;
    decision_reason: string | null;
    entry_number: string | null;
    period_label: string | null;
  }>(
    `SELECT ar.id,
            ar.request_type,
            ar.status,
            ar.decision_by,
            ar.decision_reason,
            je.entry_number,
            ap.label AS period_label
     FROM approval_requests ar
     LEFT JOIN journal_entries je ON je.id = ar.target_journal_entry_id AND je.entity_id = ar.entity_id
     LEFT JOIN accounting_periods ap ON ap.id = ar.target_period_id AND ap.entity_id = ar.entity_id
     WHERE ar.entity_id = $1 AND ar.id = $2
     LIMIT 1`,
    [params.entityId, params.approvalId],
  );
  const decided = decidedRes.rows[0];
  if (!decided || decided.status === "PENDING") return;

  const typeLabel: Record<ApprovalRequestType, string> = {
    POST_JOURNAL: "Posting Jurnal",
    CORRECTION_JOURNAL: "Jurnal Koreksi",
    CLOSE_PERIOD: "Tutup Buku",
    FINALIZE_TAX_SUMMARY: "Finalisasi Ringkasan Pajak",
  };
  const statusLabel: Record<Exclude<ApprovalRequestStatus, "PENDING">, string> = {
    APPROVED: "Disetujui",
    EDITED_AND_APPROVED: "Diubah & Disetujui",
    REJECTED: "Ditolak",
  };
  const targetDetail = decided.entry_number
    ? ` (${decided.entry_number})`
    : decided.period_label
      ? ` (${decided.period_label})`
      : "";
  const reasonClause = decided.decision_reason?.trim()
    ? ` · Alasan: ${decided.decision_reason.trim()}`
    : "";
  const actorLabel = decided.decision_by?.trim() || params.actor;
  const messageText = `Pembaruan Gerbang Persetujuan — **${typeLabel[decided.request_type]}${targetDetail}**: **${statusLabel[decided.status]}** oleh ${actorLabel}${reasonClause}.`;

  for (const conv of convRes.rows) {
    const existingUpdate = await client.query<{ id: string }>(
      `SELECT id FROM agent_messages
       WHERE conversation_id = $1
         AND entity_id = $2
         AND context_metadata->>'eventKind' = 'HITL_DECISION_UPDATE'
         AND context_metadata->>'approvalId' = $3
       LIMIT 1`,
      [conv.id, params.entityId, decided.id],
    );
    if (existingUpdate.rows.length > 0) continue;

    await client.query(
      `INSERT INTO agent_messages (
         conversation_id, entity_id, owner_scope, role, content,
         approval_request_ids, context_metadata
       )
       VALUES ($1, $2, $3, 'SYSTEM', $4, $5::jsonb, $6::jsonb)`,
      [
        conv.id,
        params.entityId,
        conv.owner_scope,
        messageText,
        JSON.stringify([decided.id]),
        JSON.stringify({
          eventKind: "HITL_DECISION_UPDATE",
          approvalId: decided.id,
          approvalStatus: decided.status,
          decisionBy: actorLabel,
        }),
      ],
    );
    await client.query(
      `UPDATE agent_conversations
       SET last_message_at = now(), updated_at = now()
       WHERE id = $1 AND entity_id = $2`,
      [conv.id, params.entityId],
    );
  }
}

export async function decideApprovalRequest(
  entityId: string,
  approvalId: string,
  input: DecideApprovalInput,
): Promise<ApprovalRequest> {
  await ensureDemoSeeded();
  const parsed = decideApprovalSchema.parse(input);

  if (parsed.decision === "REJECT" && parsed.reason.trim().length < 3) {
    throw new LedgerError(
      "Alasan penolakan wajib diisi minimal 3 karakter saat menolak pengajuan",
      400,
    );
  }

  await withTransaction(async (client) => {
    const reqRes = await client.query<ApprovalRow>(
      `SELECT id, entity_id, request_type, status, target_journal_entry_id,
              target_period_id, requested_by, rationale, evidence_summary,
              before_state, proposed_state, after_state, decision_by,
              decision_reason, decided_at, created_at
       FROM approval_requests
       WHERE id = $1 AND entity_id = $2
       FOR UPDATE`,
      [approvalId, entityId],
    );
    const reqRow = reqRes.rows[0];
    if (!reqRow) {
      throw new LedgerError("Pengajuan Gerbang Persetujuan tidak ditemukan", 404);
    }
    if (reqRow.status !== "PENDING") {
      throw new LedgerError(
        `Pengajuan ini sudah diputuskan (${reqRow.status}) dan tidak dapat diproses ulang`,
        409,
      );
    }

    if (parsed.decision === "REJECT") {
      let beforeState: Record<string, unknown> | null = reqRow.before_state;
      let afterState: Record<string, unknown> = {
        approvalRequestId: reqRow.id,
        status: "REJECTED",
        decisionReason: parsed.reason,
      };

      if (
        (reqRow.request_type === "POST_JOURNAL" ||
          reqRow.request_type === "CORRECTION_JOURNAL") &&
        reqRow.target_journal_entry_id
      ) {
        const entry = await fetchJournalEntryById(
          client,
          entityId,
          reqRow.target_journal_entry_id,
        );
        if (entry) {
          beforeState = summarizeJournalForAudit(entry);
          await client.query(
            `UPDATE journal_entries
             SET status = 'REJECTED'
             WHERE id = $1 AND entity_id = $2`,
            [entry.id, entityId],
          );
          afterState = {
            ...afterState,
            journalEntryId: entry.id,
            entryNumber: entry.entryNumber,
            journalStatus: "REJECTED",
          };
        }
      } else if (reqRow.request_type === "FINALIZE_TAX_SUMMARY") {
        await client.query(
          `UPDATE tax_summaries
           SET status = 'DRAFT',
               approval_request_id = NULL,
               updated_at = now()
           WHERE entity_id = $1 AND approval_request_id = $2 AND status = 'PENDING_APPROVAL'`,
          [entityId, reqRow.id],
        );
        afterState = {
          ...afterState,
          taxSummaryStatus: "DRAFT",
        };
      }

      await client.query(
        `UPDATE approval_requests
         SET status = 'REJECTED',
             decision_by = $1,
             decision_reason = $2,
             decided_at = now(),
             after_state = $3::jsonb
         WHERE id = $4`,
        [parsed.actor, parsed.reason, JSON.stringify(afterState), reqRow.id],
      );

      await writeAuditLog(client, {
        entityId,
        actor: parsed.actor,
        action: `REJECT_${reqRow.request_type}`,
        targetType: "APPROVAL_REQUEST",
        targetId: reqRow.id,
        rationale: parsed.reason,
        beforeState,
        afterState,
      });
      await syncAgentRunsForDecidedApproval(client, {
        entityId,
        approvalId: reqRow.id,
        actor: parsed.actor,
      });
      return;
    }

    // APPROVE or EDIT_AND_APPROVE
    if (
      parsed.decision === "EDIT_AND_APPROVE" &&
      reqRow.request_type !== "POST_JOURNAL" &&
      reqRow.request_type !== "CORRECTION_JOURNAL"
    ) {
      throw new LedgerError(
        "Ubah & Setujui hanya didukung untuk pengajuan jurnal",
        400,
      );
    }

    const finalApprovalStatus: ApprovalRequestStatus =
      parsed.decision === "EDIT_AND_APPROVE" ? "EDITED_AND_APPROVED" : "APPROVED";

    if (
      reqRow.request_type === "POST_JOURNAL" ||
      reqRow.request_type === "CORRECTION_JOURNAL"
    ) {
      if (!reqRow.target_journal_entry_id) {
        throw new LedgerError("Pengajuan jurnal tidak memiliki target jurnal", 400);
      }

      const entry = await fetchJournalEntryById(
        client,
        entityId,
        reqRow.target_journal_entry_id,
      );
      if (!entry) {
        throw new LedgerError("Target Draf Jurnal tidak ditemukan", 404);
      }
      if (entry.status !== "PENDING_APPROVAL") {
        throw new LedgerError(
          `Jurnal tidak berstatus PENDING_APPROVAL (status: ${entry.status})`,
          409,
        );
      }

      const beforeState = summarizeJournalForAudit(entry);

      if (parsed.decision === "EDIT_AND_APPROVE") {
        if (!parsed.editedJournal) {
          throw new LedgerError(
            "Perubahan jurnal (editedJournal) wajib dikirim untuk Ubah & Setujui",
            400,
          );
        }
        validateJournalLines(parsed.editedJournal.lines);
        const nextDate = parsed.editedJournal.entryDate ?? entry.entryDate;
        await assertPeriodOpenAndInRange(
          client,
          entityId,
          entry.periodId,
          nextDate,
        );
        await assertAccountsBelongToEntity(
          client,
          entityId,
          parsed.editedJournal.lines.map((l) => l.accountId),
        );

        await client.query(
          `UPDATE journal_entries
           SET entry_date = $1, description = $2, rationale = $3
           WHERE id = $4 AND entity_id = $5`,
          [
            nextDate,
            parsed.editedJournal.description,
            parsed.editedJournal.rationale || entry.rationale,
            entry.id,
            entityId,
          ],
        );

        await client.query(
          "DELETE FROM journal_lines WHERE journal_entry_id = $1",
          [entry.id],
        );

        for (let i = 0; i < parsed.editedJournal.lines.length; i++) {
          const line = parsed.editedJournal.lines[i];
          await client.query(
            `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              entry.id,
              entityId,
              line.accountId,
              i + 1,
              roundMoney(line.debit),
              roundMoney(line.credit),
              line.memo,
            ],
          );
        }
      } else {
        validateJournalLines(entry.lines);
        await assertPeriodOpenAndInRange(
          client,
          entityId,
          entry.periodId,
          entry.entryDate,
        );
      }

      await client.query(
        `UPDATE journal_entries
         SET status = 'POSTED', posted_by = $1, posted_at = now()
         WHERE id = $2 AND entity_id = $3`,
        [parsed.actor, entry.id, entityId],
      );

      const posted = await fetchJournalEntryById(client, entityId, entry.id);
      if (!posted) {
        throw new LedgerError("Gagal memuat Jurnal Terposting", 500);
      }
      const afterState = summarizeJournalForAudit(posted);

      await client.query(
        `UPDATE approval_requests
         SET status = $1,
             decision_by = $2,
             decision_reason = $3,
             decided_at = now(),
             after_state = $4::jsonb
         WHERE id = $5`,
        [
          finalApprovalStatus,
          parsed.actor,
          parsed.reason || null,
          JSON.stringify(afterState),
          reqRow.id,
        ],
      );

      await writeAuditLog(client, {
        entityId,
        actor: parsed.actor,
        action: `${finalApprovalStatus}_${reqRow.request_type}`,
        targetType: "JOURNAL_ENTRY",
        targetId: posted.id,
        rationale:
          parsed.reason ||
          reqRow.rationale ||
          `Posting ${posted.entryNumber} ke Buku Besar`,
        beforeState,
        afterState,
      });
      await syncAgentRunsForDecidedApproval(client, {
        entityId,
        approvalId: reqRow.id,
        actor: parsed.actor,
      });
      return;
    }

    if (reqRow.request_type === "CLOSE_PERIOD") {
      if (!reqRow.target_period_id) {
        throw new LedgerError("Pengajuan Tutup Buku tidak memiliki target periode", 400);
      }
      const periodRes = await client.query<PeriodRow>(
        `SELECT id, entity_id, label, start_date, end_date, status, closed_at
         FROM accounting_periods
         WHERE id = $1 AND entity_id = $2
         FOR UPDATE`,
        [reqRow.target_period_id, entityId],
      );
      const pRow = periodRes.rows[0];
      if (!pRow) {
        throw new LedgerError("Periode Akuntansi tidak ditemukan", 404);
      }
      const beforePeriod = mapPeriod(pRow);
      if (beforePeriod.status === "TUTUP_BUKU") {
        throw new LedgerError(
          `Periode Akuntansi "${beforePeriod.label}" sudah Tutup Buku`,
          409,
        );
      }

      const updatedPeriodRes = await client.query<PeriodRow>(
        `UPDATE accounting_periods
         SET status = 'TUTUP_BUKU', closed_at = now()
         WHERE id = $1 AND entity_id = $2
         RETURNING id, entity_id, label, start_date, end_date, status, closed_at`,
        [reqRow.target_period_id, entityId],
      );
      const afterPeriod = mapPeriod(updatedPeriodRes.rows[0]);

      const beforeState = {
        periodId: beforePeriod.id,
        label: beforePeriod.label,
        status: beforePeriod.status,
        closedAt: beforePeriod.closedAt,
      };
      const afterState = {
        periodId: afterPeriod.id,
        label: afterPeriod.label,
        status: afterPeriod.status,
        closedAt: afterPeriod.closedAt,
      };

      await client.query(
        `UPDATE approval_requests
         SET status = 'APPROVED',
             decision_by = $1,
             decision_reason = $2,
             decided_at = now(),
             after_state = $3::jsonb
         WHERE id = $4`,
        [
          parsed.actor,
          parsed.reason || null,
          JSON.stringify(afterState),
          reqRow.id,
        ],
      );

      await writeAuditLog(client, {
        entityId,
        actor: parsed.actor,
        action: "APPROVED_CLOSE_PERIOD",
        targetType: "ACCOUNTING_PERIOD",
        targetId: afterPeriod.id,
        rationale:
          parsed.reason ||
          reqRow.rationale ||
          `Tutup Buku Periode Akuntansi ${afterPeriod.label}`,
        beforeState,
        afterState,
      });
      await syncAgentRunsForDecidedApproval(client, {
        entityId,
        approvalId: reqRow.id,
        actor: parsed.actor,
      });
      return;
    }

    // FINALIZE_TAX_SUMMARY
    const taxUpdateRes = await client.query<{ id: string }>(
      `UPDATE tax_summaries
       SET status = 'FINALIZED',
           finalized_at = now(),
           finalized_by = $1,
           updated_at = now()
       WHERE entity_id = $2
         AND approval_request_id = $3
         AND status = 'PENDING_APPROVAL'
       RETURNING id`,
      [parsed.actor, entityId, reqRow.id],
    );
    if (taxUpdateRes.rows.length === 0) {
      throw new LedgerError(
        "Ringkasan Pajak tidak berstatus PENDING_APPROVAL untuk pengajuan ini",
        409,
      );
    }
    const finalizedTaxId = taxUpdateRes.rows[0].id;

    const afterState = {
      ...(reqRow.proposed_state ?? {}),
      taxSummaryId: finalizedTaxId,
      status: "FINALIZED",
      finalized: true,
      finalizedBy: parsed.actor,
    };
    await client.query(
      `UPDATE approval_requests
       SET status = $1,
           decision_by = $2,
           decision_reason = $3,
           decided_at = now(),
           after_state = $4::jsonb
       WHERE id = $5`,
      [
        finalApprovalStatus,
        parsed.actor,
        parsed.reason || null,
        JSON.stringify(afterState),
        reqRow.id,
      ],
    );

    await writeAuditLog(client, {
      entityId,
      actor: parsed.actor,
      action: `${finalApprovalStatus}_FINALIZE_TAX_SUMMARY`,
      targetType: "TAX_SUMMARY",
      targetId: finalizedTaxId ?? reqRow.id,
      rationale: parsed.reason || reqRow.rationale,
      beforeState: reqRow.before_state,
      afterState,
    });
    await syncAgentRunsForDecidedApproval(client, {
      entityId,
      approvalId: reqRow.id,
      actor: parsed.actor,
    });
  });

  const decided = await getApprovalRequest(entityId, approvalId);
  if (!decided) {
    throw new LedgerError("Gagal memuat status keputusan Gerbang Persetujuan", 500);
  }
  return decided;
}
