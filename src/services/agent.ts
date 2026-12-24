import { tool } from "ai";
import { z } from "zod";
import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import {
  buildAgentSystemPrompt,
  buildDynamicPlanPrompt,
  dynamicPlanSchema,
  wrapUntrustedText,
} from "@/lib/ai/agent-prompts";
import { getGeminiAdapter, resolveGeminiModelId } from "@/lib/ai/gemini-adapter";
import {
  resolveAgentMaxRetries,
  resolveAgentTimeoutMs,
  sanitizeProviderErrorMessage,
  withTimeoutAndRetry,
} from "@/lib/ai/resilience";
import { logAgentEvent } from "@/lib/logger";
import { searchTaxRegulation } from "@/lib/tax-regulations";
import {
  checkDuplicateDocuments,
  detectLedgerAnomalies,
} from "@/services/anomalies";
import { writeAuditLog } from "@/services/audit";
import {
  extractSourceDocument,
  listSourceDocuments,
} from "@/services/documents";
import { getEntityContext } from "@/services/entities";
import {
  LedgerError,
  createDraftJournal,
  listJournalEntries,
  requestClosePeriod,
  requestCorrectionJournal,
  submitJournalForApproval,
} from "@/services/ledger";
import {
  listBankMutations,
  parseExistingBankStatementDocument,
  reconcileBankMutations,
} from "@/services/reconciliation";
import { generateFinancialStatements } from "@/services/reports";
import {
  calculatePreliminaryTax,
  requestFinalizeTaxSummary,
} from "@/services/tax";
import type {
  AgentRun,
  AgentRunStatus,
  AgentRunTriggerMode,
  AgentStreamEvent,
  AgentToolCall,
  AgentToolCallStatus,
  AgentToolCategory,
  JournalEntry,
  SourceDocument,
} from "@/types/domain";

export const AUTONOMOUS_TOOLS = [
  "extract_source_document",
  "list_chart_of_accounts",
  "list_source_documents",
  "list_journal_entries",
  "list_accounting_periods",
  "check_duplicate_documents",
  "create_draft_journal",
  "parse_bank_statement",
  "reconcile_bank_mutations",
  "detect_ledger_anomalies",
  "generate_financial_statements",
  "calculate_preliminary_tax",
  "search_tax_regulation",
] as const;

export const HITL_GATED_TOOLS = [
  "request_post_journals",
  "request_correction_journal",
  "request_close_period",
  "request_finalize_tax_summary",
] as const;

export type AutonomousToolName = (typeof AUTONOMOUS_TOOLS)[number];
export type HitlGatedToolName = (typeof HITL_GATED_TOOLS)[number];
export type AgentToolName = AutonomousToolName | HitlGatedToolName;

const AGENT_ACTOR = "Agen Pembukuan";
const DEFAULT_WORKFLOW_INSTRUCTION =
  "Proses seluruh Dokumen Sumber yang belum dijurnal, cek duplikat, rekonsiliasi Mutasi Bank, deteksi Anomali, buat Draf Jurnal, siapkan Laporan Keuangan & Ringkasan Pajak dengan rujukan regulasi, lalu ajukan Draf Jurnal ke Gerbang Persetujuan.";

export const runAgentRequestSchema = z.object({
  triggerMode: z.enum(["WORKFLOW", "COMMAND_BAR"]).optional().default("WORKFLOW"),
  instruction: z.string().trim().max(1000).optional().default(""),
  stream: z.boolean().optional().default(true),
});

interface AgentRunRow {
  id: string;
  entity_id: string;
  trigger_mode: AgentRunTriggerMode;
  instruction: string;
  adapter_mode: "LIVE" | "STUB";
  model_id: string | null;
  fallback_used: boolean | null;
  fallback_reason: string | null;
  hitl_outcome_summary: string | null;
  hitl_synced_at: Date | string | null;
  status: AgentRunStatus;
  plan_steps: string[] | null;
  summary: string;
  pending_approval_ids: string[] | null;
  error_message: string | null;
  actor: string;
  started_at: Date | string;
  completed_at: Date | string | null;
}

interface AgentToolCallRow {
  id: string;
  run_id: string;
  entity_id: string;
  step_index: number;
  tool_name: string;
  tool_category: AgentToolCategory;
  args: Record<string, unknown> | null;
  outcome: Record<string, unknown> | null;
  outcome_summary: string;
  status: AgentToolCallStatus;
  duration_ms: number;
  created_at: Date | string;
}

function toIsoTimestamp(value: Date | string | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapToolCall(row: AgentToolCallRow): AgentToolCall {
  return {
    id: row.id,
    runId: row.run_id,
    entityId: row.entity_id,
    stepIndex: row.step_index,
    toolName: row.tool_name,
    toolCategory: row.tool_category,
    args: row.args ?? {},
    outcome: row.outcome ?? null,
    outcomeSummary: row.outcome_summary,
    status: row.status,
    durationMs: row.duration_ms,
    createdAt: toIsoTimestamp(row.created_at) ?? "",
  };
}

function mapRun(row: AgentRunRow, toolCalls: AgentToolCall[]): AgentRun {
  return {
    id: row.id,
    entityId: row.entity_id,
    triggerMode: row.trigger_mode,
    instruction: row.instruction,
    adapterMode: row.adapter_mode,
    modelId: row.model_id ?? null,
    fallbackUsed: Boolean(row.fallback_used),
    fallbackReason: row.fallback_reason ?? null,
    hitlOutcomeSummary: row.hitl_outcome_summary ?? null,
    hitlSyncedAt: toIsoTimestamp(row.hitl_synced_at),
    status: row.status,
    planSteps: Array.isArray(row.plan_steps) ? row.plan_steps : [],
    summary: row.summary,
    pendingApprovalIds: Array.isArray(row.pending_approval_ids)
      ? row.pending_approval_ids
      : [],
    errorMessage: row.error_message,
    actor: row.actor,
    startedAt: toIsoTimestamp(row.started_at) ?? "",
    completedAt: toIsoTimestamp(row.completed_at),
    toolCalls,
  };
}

export async function listAgentRuns(
  entityId: string,
  limit = 20,
): Promise<AgentRun[]> {
  await ensureDemoSeeded();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
  const runsRes = await query<AgentRunRow>(
    `SELECT * FROM agent_runs
     WHERE entity_id = $1
     ORDER BY started_at DESC, id DESC
     LIMIT $2`,
    [entityId, safeLimit],
  );
  if (runsRes.rows.length === 0) return [];

  const runIds = runsRes.rows.map((r) => r.id);
  const callsRes = await query<AgentToolCallRow>(
    `SELECT * FROM agent_tool_calls
     WHERE run_id = ANY($1::uuid[])
     ORDER BY step_index ASC, created_at ASC`,
    [runIds],
  );

  const callsByRun = new Map<string, AgentToolCall[]>();
  for (const row of callsRes.rows) {
    const mapped = mapToolCall(row);
    const list = callsByRun.get(mapped.runId) ?? [];
    list.push(mapped);
    callsByRun.set(mapped.runId, list);
  }

  return runsRes.rows.map((row) => mapRun(row, callsByRun.get(row.id) ?? []));
}

export async function getAgentRun(
  entityId: string,
  runId: string,
): Promise<AgentRun | null> {
  await ensureDemoSeeded();
  const runRes = await query<AgentRunRow>(
    `SELECT * FROM agent_runs WHERE entity_id = $1 AND id = $2`,
    [entityId, runId],
  );
  const row = runRes.rows[0];
  if (!row) return null;

  const callsRes = await query<AgentToolCallRow>(
    `SELECT * FROM agent_tool_calls
     WHERE run_id = $1
     ORDER BY step_index ASC, created_at ASC`,
    [runId],
  );
  return mapRun(row, callsRes.rows.map(mapToolCall));
}

function formatRp(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

function buildDraftLinesForDocument(params: {
  doc: SourceDocument;
  taxStatus: "NON_PKP" | "PKP";
  accountsByCode: Map<string, { id: string; code: string; name: string; category: string; isCashOrBank: boolean }>;
  fallbackAccounts: Array<{ id: string; code: string; name: string; category: string; isCashOrBank: boolean }>;
}): Array<{ accountId: string; debit: number; credit: number; memo: string }> | null {
  const ex = params.doc.extractedData;
  if (!ex || ex.totalAmount <= 0) return null;

  const expenseAcc =
    params.accountsByCode.get(ex.suggestedAccountCode) ??
    params.accountsByCode.get("5240") ??
    params.fallbackAccounts.find((a) => a.category === "BEBAN");
  const paymentAcc =
    params.accountsByCode.get(ex.suggestedPaymentAccountCode) ??
    params.accountsByCode.get("1120") ??
    params.fallbackAccounts.find((a) => a.isCashOrBank);
  const ppnMasukanAcc = params.accountsByCode.get("1140");

  if (!expenseAcc || !paymentAcc) return null;

  const total = Math.round(ex.totalAmount * 100) / 100;
  const taxAmount =
    params.taxStatus === "PKP" && ppnMasukanAcc && ex.taxAmount > 0 && ex.taxAmount < total
      ? Math.round(ex.taxAmount * 100) / 100
      : 0;
  const netExpense = Math.round((total - taxAmount) * 100) / 100;

  const lines: Array<{ accountId: string; debit: number; credit: number; memo: string }> = [
    {
      accountId: expenseAcc.id,
      debit: netExpense,
      credit: 0,
      memo: `${ex.vendor} (${ex.invoiceNumber || params.doc.fileName})`,
    },
  ];
  if (taxAmount > 0 && ppnMasukanAcc) {
    lines.push({
      accountId: ppnMasukanAcc.id,
      debit: taxAmount,
      credit: 0,
      memo: `PPN Masukan ${ex.vendor}`,
    });
  }
  lines.push({
    accountId: paymentAcc.id,
    debit: 0,
    credit: total,
    memo: `Pembayaran ${ex.vendor}`,
  });
  return lines;
}

interface ToolRecorderContext {
  runId: string;
  entityId: string;
  onEvent?: (event: AgentStreamEvent) => void;
  recordedCalls: AgentToolCall[];
  pendingApprovalIds: Set<string>;
  nextStep: () => number;
}

async function recordToolExecution<TResult>(
  ctx: ToolRecorderContext,
  toolName: AgentToolName,
  toolCategory: AgentToolCategory,
  args: Record<string, unknown>,
  fn: () => Promise<{
    result: TResult;
    outcome: Record<string, unknown>;
    outcomeSummary: string;
    targetType: string;
    targetId?: string | null;
    approvalIds?: string[];
  }>,
): Promise<TResult> {
  const stepIndex = ctx.nextStep();
  ctx.onEvent?.({
    type: "tool_call_start",
    runId: ctx.runId,
    stepIndex,
    toolName,
    toolCategory,
    args,
  });

  const startedAt = Date.now();
  try {
    const exec = await fn();
    const durationMs = Math.max(0, Date.now() - startedAt);
    if (exec.approvalIds) {
      for (const id of exec.approvalIds) {
        if (id) ctx.pendingApprovalIds.add(id);
      }
    }

    const saved = await withTransaction(async (client) => {
      const callRes = await client.query<AgentToolCallRow>(
        `INSERT INTO agent_tool_calls (
           run_id, entity_id, step_index, tool_name, tool_category,
           args, outcome, outcome_summary, status, duration_ms
         )
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, 'SUCCESS', $9)
         RETURNING *`,
        [
          ctx.runId,
          ctx.entityId,
          stepIndex,
          toolName,
          toolCategory,
          JSON.stringify(args),
          JSON.stringify(exec.outcome),
          exec.outcomeSummary,
          durationMs,
        ],
      );

      await writeAuditLog(client, {
        entityId: ctx.entityId,
        actor: AGENT_ACTOR,
        action: "AGENT_TOOL_CALL",
        targetType: exec.targetType,
        targetId: exec.targetId ?? null,
        rationale: `[${toolCategory}] ${toolName}: ${exec.outcomeSummary}`,
        afterState: {
          runId: ctx.runId,
          toolName,
          toolCategory,
          stepIndex,
          status: "SUCCESS",
          outcome: exec.outcome,
        },
      });

      return mapToolCall(callRes.rows[0]);
    });

    ctx.recordedCalls.push(saved);
    ctx.onEvent?.({
      type: "tool_call_result",
      runId: ctx.runId,
      toolCall: saved,
    });
    return exec.result;
  } catch (err) {
    const durationMs = Math.max(0, Date.now() - startedAt);
    const errorMessage = err instanceof Error ? err.message : "Tool gagal dieksekusi";
    const saved = await withTransaction(async (client) => {
      const callRes = await client.query<AgentToolCallRow>(
        `INSERT INTO agent_tool_calls (
           run_id, entity_id, step_index, tool_name, tool_category,
           args, outcome, outcome_summary, status, duration_ms
         )
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, 'ERROR', $9)
         RETURNING *`,
        [
          ctx.runId,
          ctx.entityId,
          stepIndex,
          toolName,
          toolCategory,
          JSON.stringify(args),
          JSON.stringify({ error: errorMessage }),
          errorMessage,
          durationMs,
        ],
      );

      await writeAuditLog(client, {
        entityId: ctx.entityId,
        actor: AGENT_ACTOR,
        action: "AGENT_TOOL_CALL",
        targetType: "AGENT_TOOL",
        targetId: ctx.runId,
        rationale: `[${toolCategory}] ${toolName} gagal: ${errorMessage}`,
        afterState: {
          runId: ctx.runId,
          toolName,
          toolCategory,
          stepIndex,
          status: "ERROR",
          error: errorMessage,
        },
      });

      return mapToolCall(callRes.rows[0]);
    });

    ctx.recordedCalls.push(saved);
    ctx.onEvent?.({
      type: "tool_call_result",
      runId: ctx.runId,
      toolCall: saved,
    });
    throw err;
  }
}

export function buildAgentTools(rec: ToolRecorderContext) {
  const { entityId } = rec;

  return {
    // ── 13 AUTONOMOUS TOOLS ─────────────────────────────────────────────
    extract_source_document: tool({
      description:
        "Ekstrak data terstruktur (pemasok, tanggal, nominal, item, indikasi pajak, skor keyakinan) dari Dokumen Sumber.",
      parameters: z.object({
        documentId: z.string().uuid(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "extract_source_document", "AUTONOMOUS", args, async () => {
          const doc = await extractSourceDocument(entityId, args.documentId, {
            actor: AGENT_ACTOR,
          });
          return {
            result: {
              documentId: doc.id,
              fileName: doc.fileName,
              status: doc.status,
              confidenceScore: doc.confidenceScore,
              extractedData: doc.extractedData,
            },
            outcome: {
              documentId: doc.id,
              fileName: doc.fileName,
              vendor: doc.extractedData?.vendor ?? null,
              totalAmount: doc.extractedData?.totalAmount ?? null,
              confidenceScore: doc.confidenceScore,
            },
            outcomeSummary: `Ekstraksi "${doc.fileName}" selesai (${doc.extractedData?.vendor ?? "-"}, ${formatRp(doc.extractedData?.totalAmount ?? 0)}, keyakinan ${Math.round((doc.confidenceScore ?? 0) * 100)}%).`,
            targetType: "SOURCE_DOCUMENT",
            targetId: doc.id,
          };
        }),
    }),

    list_chart_of_accounts: tool({
      description:
        "Tampilkan Daftar Akun SAK EMKM aktif beserta ID, kode, kategori, dan penanda akun Kas/Bank untuk Entitas aktif.",
      parameters: z.object({}),
      execute: async () =>
        recordToolExecution(rec, "list_chart_of_accounts", "AUTONOMOUS", {}, async () => {
          const ctx = await getEntityContext(entityId);
          if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);
          return {
            result: {
              entityName: ctx.entity.name,
              taxStatus: ctx.entity.taxStatus,
              accounts: ctx.accounts.map((a) => ({
                id: a.id,
                code: a.code,
                name: a.name,
                category: a.category,
                isCashOrBank: a.isCashOrBank,
              })),
            },
            outcome: {
              accountCount: ctx.accounts.length,
              taxStatus: ctx.entity.taxStatus,
            },
            outcomeSummary: `${ctx.accounts.length} akun SAK EMKM aktif dimuat untuk ${ctx.entity.name} (${ctx.entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"}).`,
            targetType: "CHART_OF_ACCOUNTS",
            targetId: entityId,
          };
        }),
    }),

    list_source_documents: tool({
      description:
        "Tampilkan daftar Dokumen Sumber milik Entitas aktif (filter opsional berdasarkan status atau tipe dokumen) tanpa perlu mengetahui UUID sebelumnya.",
      parameters: z.object({
        status: z.enum(["UPLOADED", "EXTRACTED", "PARSED", "ERROR"]).optional(),
        documentType: z
          .enum(["RECEIPT", "INVOICE", "TRANSFER_PROOF", "BANK_STATEMENT", "OTHER"])
          .optional(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "list_source_documents", "AUTONOMOUS", args, async () => {
          const allDocs = await listSourceDocuments(entityId);
          const filtered = allDocs.filter((doc) => {
            if (args.status && doc.status !== args.status) return false;
            if (args.documentType && doc.documentType !== args.documentType) return false;
            return true;
          });
          return {
            result: {
              count: filtered.length,
              documents: filtered.map((d) => ({
                id: d.id,
                fileName: d.fileName,
                documentType: d.documentType,
                status: d.status,
                confidenceScore: d.confidenceScore,
                vendor: d.extractedData?.vendor ?? null,
                documentDate: d.extractedData?.documentDate ?? null,
                invoiceNumber: d.extractedData?.invoiceNumber ?? null,
                totalAmount: d.extractedData?.totalAmount ?? null,
                isSyntheticSample: d.isSyntheticSample,
                createdAt: d.createdAt,
              })),
            },
            outcome: {
              count: filtered.length,
              statusFilter: args.status ?? null,
              documentTypeFilter: args.documentType ?? null,
            },
            outcomeSummary: `${filtered.length} Dokumen Sumber ditemukan untuk Entitas aktif${args.status ? ` (status: ${args.status})` : ""}.`,
            targetType: "SOURCE_DOCUMENT",
            targetId: entityId,
          };
        }),
    }),

    list_journal_entries: tool({
      description:
        "Tampilkan daftar Draf Jurnal, Pending Approval, Jurnal Terposting, atau Ditolak milik Entitas aktif beserta ID, nomor jurnal, tanggal, dan ringkasan baris.",
      parameters: z.object({
        status: z
          .enum(["DRAFT", "PENDING_APPROVAL", "POSTED", "REJECTED"])
          .optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "list_journal_entries", "AUTONOMOUS", args, async () => {
          const entries = await listJournalEntries(entityId, args.status);
          const sliced = entries.slice(0, args.limit ?? 50);
          return {
            result: {
              count: sliced.length,
              totalAvailable: entries.length,
              entries: sliced.map((e) => ({
                id: e.id,
                entryNumber: e.entryNumber,
                entryDate: e.entryDate,
                periodId: e.periodId,
                periodLabel: e.periodLabel,
                description: e.description,
                status: e.status,
                sourceType: e.sourceType,
                sourceDocumentId: e.sourceDocumentId,
                reversesEntryId: e.reversesEntryId,
                totalDebit: e.totalDebit,
                totalCredit: e.totalCredit,
                lineCount: e.lines.length,
                lines: e.lines.map((l) => ({
                  accountCode: l.accountCode,
                  accountName: l.accountName,
                  debit: l.debit,
                  credit: l.credit,
                })),
              })),
            },
            outcome: {
              count: sliced.length,
              totalAvailable: entries.length,
              statusFilter: args.status ?? null,
            },
            outcomeSummary: `${sliced.length} jurnal ditemukan${args.status ? ` (status: ${args.status})` : ""} untuk Entitas aktif.`,
            targetType: "JOURNAL_ENTRY",
            targetId: entityId,
          };
        }),
    }),

    list_accounting_periods: tool({
      description:
        "Tampilkan daftar Periode Akuntansi (TERBUKA atau TUTUP_BUKU) milik Entitas aktif beserta ID dan rentang tanggalnya.",
      parameters: z.object({
        status: z.enum(["TERBUKA", "TUTUP_BUKU"]).optional(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "list_accounting_periods", "AUTONOMOUS", args, async () => {
          const ctx = await getEntityContext(entityId);
          if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);
          const periods = ctx.periods.filter((p) =>
            args.status ? p.status === args.status : true,
          );
          return {
            result: {
              count: periods.length,
              periods: periods.map((p) => ({
                id: p.id,
                label: p.label,
                startDate: p.startDate,
                endDate: p.endDate,
                status: p.status,
                closedAt: p.closedAt,
              })),
            },
            outcome: {
              count: periods.length,
              statusFilter: args.status ?? null,
            },
            outcomeSummary: `${periods.length} Periode Akuntansi ditemukan${args.status ? ` (status: ${args.status})` : ""} untuk ${ctx.entity.name}.`,
            targetType: "ACCOUNTING_PERIOD",
            targetId: entityId,
          };
        }),
    }),

    check_duplicate_documents: tool({
      description:
        "Periksa duplikasi Dokumen Sumber berdasarkan hash file, nomor faktur, atau kesamaan nominal dan vendor.",
      parameters: z.object({}),
      execute: async () =>
        recordToolExecution(rec, "check_duplicate_documents", "AUTONOMOUS", {}, async () => {
          const duplicates = await checkDuplicateDocuments(entityId, AGENT_ACTOR);
          return {
            result: {
              duplicateCount: duplicates.length,
              duplicates: duplicates.map((d) => ({
                id: d.id,
                title: d.title,
                severity: d.severity,
                relatedDocumentId: d.relatedDocumentId,
              })),
            },
            outcome: {
              duplicateCount: duplicates.length,
            },
            outcomeSummary:
              duplicates.length > 0
                ? `${duplicates.length} potensi duplikat Dokumen Sumber terdeteksi.`
                : "Tidak ditemukan duplikat Dokumen Sumber.",
            targetType: "ANOMALY",
            targetId: entityId,
          };
        }),
    }),

    create_draft_journal: tool({
      description:
        "Buat Draf Jurnal double-entry seimbang (Debit = Kredit) berstatus DRAFT. Tidak pernah langsung memposting ke Buku Besar.",
      parameters: z.object({
        periodId: z.string().uuid(),
        entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().min(3).max(300),
        rationale: z.string().max(600).optional().default(""),
        sourceDocumentId: z.string().uuid().nullable().optional(),
        lines: z
          .array(
            z.object({
              accountId: z.string().uuid(),
              debit: z.number().min(0),
              credit: z.number().min(0),
              memo: z.string().optional().default(""),
            }),
          )
          .min(2),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "create_draft_journal", "AUTONOMOUS", args, async () => {
          const journal = await createDraftJournal(entityId, {
            periodId: args.periodId,
            entryDate: args.entryDate,
            description: args.description,
            rationale: args.rationale,
            sourceType: "AGENT",
            sourceDocumentId: args.sourceDocumentId ?? null,
            createdBy: AGENT_ACTOR,
            lines: args.lines,
          });
          return {
            result: {
              journalId: journal.id,
              entryNumber: journal.entryNumber,
              status: journal.status,
              totalDebit: journal.totalDebit,
              totalCredit: journal.totalCredit,
            },
            outcome: {
              journalId: journal.id,
              entryNumber: journal.entryNumber,
              status: journal.status,
              totalDebit: journal.totalDebit,
            },
            outcomeSummary: `Draf Jurnal ${journal.entryNumber} dibuat (${formatRp(journal.totalDebit)}, status DRAFT — belum diposting ke Buku Besar).`,
            targetType: "JOURNAL_ENTRY",
            targetId: journal.id,
          };
        }),
    }),

    parse_bank_statement: tool({
      description:
        "Parse file Mutasi Bank (CSV/XLSX) jika documentId diberikan, atau ringkas baris Mutasi Bank yang sudah tersimpan.",
      parameters: z.object({
        documentId: z.string().uuid().optional(),
      }),
      execute: async (args) =>
        recordToolExecution<{
          parsedCount?: number;
          sourceDocumentId?: string;
          totalMutations?: number;
          unmatched?: number;
          mismatched?: number;
          matched?: number;
        }>(rec, "parse_bank_statement", "AUTONOMOUS", args, async () => {
          if (args.documentId) {
            const docs = await listSourceDocuments(entityId);
            const target = docs.find((d) => d.id === args.documentId);
            if (!target) {
              throw new LedgerError("Dokumen Mutasi Bank tidak ditemukan", 404);
            }
            if (target.status === "UPLOADED") {
              const parsed = await parseExistingBankStatementDocument(
                entityId,
                target.id,
                AGENT_ACTOR,
              );
              return {
                result: {
                  parsedCount: parsed.mutations.length,
                  sourceDocumentId: parsed.sourceDocument.id,
                },
                outcome: {
                  parsedCount: parsed.mutations.length,
                  fileName: target.fileName,
                },
                outcomeSummary: `Mutasi Bank "${target.fileName}" diparse: ${parsed.mutations.length} baris baru.`,
                targetType: "BANK_MUTATION",
                targetId: parsed.sourceDocument.id,
              };
            }
          }

          const mutations = await listBankMutations(entityId);
          return {
            result: {
              totalMutations: mutations.length,
              unmatched: mutations.filter((m) => m.reconciliationStatus === "UNMATCHED").length,
              mismatched: mutations.filter((m) => m.reconciliationStatus === "MISMATCHED").length,
              matched: mutations.filter((m) => m.reconciliationStatus === "MATCHED").length,
            },
            outcome: {
              totalMutations: mutations.length,
            },
            outcomeSummary: `${mutations.length} baris Mutasi Bank siap direkonsiliasi.`,
            targetType: "BANK_MUTATION",
            targetId: entityId,
          };
        }),
    }),

    reconcile_bank_mutations: tool({
      description:
        "Cocokkan Mutasi Bank dengan Jurnal Terposting dan Draf Jurnal pada akun Kas/Bank untuk menemukan selisih atau baris belum cocok.",
      parameters: z.object({}),
      execute: async () =>
        recordToolExecution(rec, "reconcile_bank_mutations", "AUTONOMOUS", {}, async () => {
          const summary = await reconcileBankMutations(entityId, AGENT_ACTOR);
          return {
            result: {
              total: summary.total,
              matched: summary.matched,
              mismatched: summary.mismatched,
              unmatched: summary.unmatched,
            },
            outcome: {
              total: summary.total,
              matched: summary.matched,
              mismatched: summary.mismatched,
              unmatched: summary.unmatched,
            },
            outcomeSummary: `Rekonsiliasi Bank selesai: ${summary.matched} cocok, ${summary.mismatched} selisih, ${summary.unmatched} belum cocok (dari ${summary.total} mutasi).`,
            targetType: "RECONCILIATION",
            targetId: entityId,
          };
        }),
    }),

    detect_ledger_anomalies: tool({
      description:
        "Deteksi 5 kelas Anomali (duplikat, selisih mutasi bank, jurnal tak seimbang, transaksi tak wajar, risiko salah klasifikasi/pajak).",
      parameters: z.object({}),
      execute: async () =>
        recordToolExecution(rec, "detect_ledger_anomalies", "AUTONOMOUS", {}, async () => {
          const anomalies = await detectLedgerAnomalies(entityId, AGENT_ACTOR);
          const openCount = anomalies.filter(
            (a) => a.status === "OPEN" || a.status === "CORRECTION_PROPOSED",
          ).length;
          return {
            result: {
              totalAnomalies: anomalies.length,
              openCount,
              anomalies: anomalies.map((a) => ({
                id: a.id,
                anomalyClass: a.anomalyClass,
                severity: a.severity,
                status: a.status,
                title: a.title,
              })),
            },
            outcome: {
              totalAnomalies: anomalies.length,
              openCount,
            },
            outcomeSummary: `Deteksi Anomali selesai: ${openCount} Anomali terbuka dari ${anomalies.length} temuan.`,
            targetType: "ANOMALY",
            targetId: entityId,
          };
        }),
    }),

    generate_financial_statements: tool({
      description:
        "Hitung Laporan Laba Rugi dan Laporan Posisi Keuangan (Neraca) SAK EMKM secara deterministik dari Buku Besar.",
      parameters: z.object({
        periodId: z.string().uuid().optional(),
      }),
      execute: async (args) =>
        recordToolExecution(
          rec,
          "generate_financial_statements",
          "AUTONOMOUS",
          args,
          async () => {
            const statements = await generateFinancialStatements(
              entityId,
              args.periodId,
            );
            return {
              result: {
                periodLabel: statements.period.label,
                totalRevenue: statements.incomeStatement.totalRevenue,
                totalExpenses: statements.incomeStatement.totalExpenses,
                netIncome: statements.incomeStatement.netIncome,
                totalAssets: statements.balanceSheet.totalAssets,
                totalLiabilitiesAndEquity:
                  statements.balanceSheet.totalLiabilitiesAndEquity,
                isBalanced: statements.balanceSheet.isBalanced,
              },
              outcome: {
                periodLabel: statements.period.label,
                netIncome: statements.incomeStatement.netIncome,
                totalAssets: statements.balanceSheet.totalAssets,
                isBalanced: statements.balanceSheet.isBalanced,
              },
              outcomeSummary: `Laporan Keuangan ${statements.period.label}: Laba Bersih ${formatRp(statements.incomeStatement.netIncome)}, Total Aset ${formatRp(statements.balanceSheet.totalAssets)} (${statements.balanceSheet.isBalanced ? "Neraca Seimbang" : "Tidak Seimbang"}).`,
              targetType: "FINANCIAL_STATEMENTS",
              targetId: statements.period.id,
            };
          },
        ),
    }),

    calculate_preliminary_tax: tool({
      description:
        "Hitung Ringkasan Pajak awal secara deterministik (PPh Final UMKM 0,5% atau PPN PKP Masukan/Keluaran) beserta sitasi regulasi.",
      parameters: z.object({
        periodId: z.string().uuid().optional(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "calculate_preliminary_tax", "AUTONOMOUS", args, async () => {
          const summary = await calculatePreliminaryTax(entityId, args.periodId);
          return {
            result: {
              taxSummaryId: summary.id,
              periodLabel: summary.periodLabel,
              taxRegime: summary.taxRegime,
              status: summary.status,
              netTaxPayable: summary.netTaxPayable,
              citationCodes: summary.citations.map((c) => c.code),
            },
            outcome: {
              taxSummaryId: summary.id,
              taxRegime: summary.taxRegime,
              netTaxPayable: summary.netTaxPayable,
              status: summary.status,
            },
            outcomeSummary: `Ringkasan Pajak (${summary.taxRegime === "PPN_PKP" ? "PPN PKP" : "PPh Final UMKM 0,5%"}): ${formatRp(Math.abs(summary.netTaxPayable))} (${summary.status}, ${summary.citations.length} sitasi regulasi).`,
            targetType: "TAX_SUMMARY",
            targetId: summary.id,
          };
        }),
    }),

    search_tax_regulation: tool({
      description:
        "Cari referensi regulasi perpajakan dan standar akuntansi Indonesia (PP 55/2022, UU HPP, PMK PPN, SAK EMKM).",
      parameters: z.object({
        query: z.string(),
        category: z
          .enum(["PP_55_2022", "UU_HPP", "PMK_PPN", "SAK_EMKM"])
          .optional(),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "search_tax_regulation", "AUTONOMOUS", args, async () => {
          const citations = searchTaxRegulation(args.query, args.category);
          return {
            result: {
              count: citations.length,
              citations: citations.slice(0, 5).map((c) => ({
                code: c.code,
                title: c.title,
                articleRef: c.articleRef,
                url: c.url,
              })),
            },
            outcome: {
              count: citations.length,
              codes: citations.slice(0, 5).map((c) => c.code),
            },
            outcomeSummary: `${citations.length} rujukan regulasi ditemukan untuk "${args.query}"${citations[0] ? ` (teratas: ${citations[0].code})` : ""}.`,
            targetType: "TAX_REGULATION",
            targetId: null,
          };
        }),
    }),

    // ── 4 CODE-ENFORCED HITL-GATED TOOLS ────────────────────────────────
    // Strictly create PENDING approval_requests; never directly mutate
    // POSTED Buku Besar, TUTUP_BUKU Periode Akuntansi, or FINALIZED Ringkasan Pajak.
    request_post_journals: tool({
      description:
        "[GERBANG HITL] Ajukan satu atau lebih Draf Jurnal berstatus DRAFT ke Gerbang Persetujuan untuk diposting ke Buku Besar.",
      parameters: z.object({
        journalEntryIds: z.array(z.string().uuid()).min(1),
        rationale: z.string().min(3).max(600),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "request_post_journals", "HITL_GATED", args, async () => {
          const uniqueIds = Array.from(new Set(args.journalEntryIds));
          const checkRes = await query<{ id: string; status: string }>(
            `SELECT id, status FROM journal_entries
             WHERE entity_id = $1 AND id = ANY($2::uuid[])`,
            [entityId, uniqueIds],
          );
          const statusById = new Map(checkRes.rows.map((r) => [r.id, r.status]));
          for (const journalId of uniqueIds) {
            const status = statusById.get(journalId);
            if (!status) {
              throw new LedgerError(
                `Draf Jurnal ${journalId} tidak ditemukan untuk Entitas ini`,
                404,
              );
            }
            if (status !== "DRAFT") {
              throw new LedgerError(
                `Draf Jurnal ${journalId} tidak berstatus DRAFT (status saat ini: ${status})`,
                409,
              );
            }
          }

          const approvalIds: string[] = [];
          try {
            for (const journalId of uniqueIds) {
              const approval = await submitJournalForApproval(entityId, journalId, {
                requestedBy: AGENT_ACTOR,
                rationale: args.rationale,
                evidenceSummary: [
                  {
                    label: "Sumber Pengajuan",
                    detail: `Agen Pembukuan (run ${rec.runId.slice(0, 8)}) — menunggu persetujuan manusia`,
                    refId: rec.runId,
                  },
                ],
              });
              approvalIds.push(approval.id);
            }
          } catch (err) {
            for (const id of approvalIds) {
              rec.pendingApprovalIds.add(id);
            }
            throw err;
          }
          return {
            result: {
              status: "PENDING",
              approvalRequestIds: approvalIds,
              message:
                "Pengajuan posting jurnal masuk ke Gerbang Persetujuan. Buku Besar belum berubah.",
            },
            outcome: {
              status: "PENDING",
              approvalCount: approvalIds.length,
              approvalRequestIds: approvalIds,
            },
            outcomeSummary: `${approvalIds.length} pengajuan POST_JOURNAL dibuat berstatus PENDING di Gerbang Persetujuan.`,
            targetType: "APPROVAL_REQUEST",
            targetId: approvalIds[0] ?? null,
            approvalIds,
          };
        }),
    }),

    request_correction_journal: tool({
      description:
        "[GERBANG HITL] Ajukan Jurnal Koreksi atas Jurnal Terposting ke Gerbang Persetujuan. Tidak pernah mengubah jurnal lama.",
      parameters: z.object({
        originalJournalId: z.string().uuid(),
        periodId: z.string().uuid().optional(),
        entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().min(3).max(300),
        rationale: z.string().min(5).max(600),
        lines: z
          .array(
            z.object({
              accountId: z.string().uuid(),
              debit: z.number().min(0),
              credit: z.number().min(0),
              memo: z.string().optional().default(""),
            }),
          )
          .min(2),
      }),
      execute: async (args) =>
        recordToolExecution(
          rec,
          "request_correction_journal",
          "HITL_GATED",
          args,
          async () => {
            const approval = await requestCorrectionJournal(
              entityId,
              args.originalJournalId,
              {
                periodId: args.periodId,
                entryDate: args.entryDate,
                description: args.description,
                rationale: args.rationale,
                requestedBy: AGENT_ACTOR,
                lines: args.lines,
              },
            );
            return {
              result: {
                status: approval.status,
                approvalRequestId: approval.id,
                message:
                  "Usulan Jurnal Koreksi masuk ke Gerbang Persetujuan. Buku Besar belum berubah.",
              },
              outcome: {
                status: approval.status,
                approvalRequestId: approval.id,
                originalJournalId: args.originalJournalId,
              },
              outcomeSummary: `Pengajuan CORRECTION_JOURNAL (${approval.status}) dibuat di Gerbang Persetujuan.`,
              targetType: "APPROVAL_REQUEST",
              targetId: approval.id,
              approvalIds: [approval.id],
            };
          },
        ),
    }),

    request_close_period: tool({
      description:
        "[GERBANG HITL] Ajukan Tutup Buku Periode Akuntansi ke Gerbang Persetujuan. Tidak pernah langsung mengunci periode.",
      parameters: z.object({
        periodId: z.string().uuid(),
        rationale: z.string().min(5).max(600),
      }),
      execute: async (args) =>
        recordToolExecution(rec, "request_close_period", "HITL_GATED", args, async () => {
          const approval = await requestClosePeriod(entityId, args.periodId, {
            requestedBy: AGENT_ACTOR,
            rationale: args.rationale,
          });
          return {
            result: {
              status: approval.status,
              approvalRequestId: approval.id,
              message:
                "Pengajuan Tutup Buku masuk ke Gerbang Persetujuan. Periode Akuntansi masih Terbuka.",
            },
            outcome: {
              status: approval.status,
              approvalRequestId: approval.id,
              periodId: args.periodId,
            },
            outcomeSummary: `Pengajuan CLOSE_PERIOD (${approval.status}) dibuat di Gerbang Persetujuan; periode tetap Terbuka.`,
            targetType: "APPROVAL_REQUEST",
            targetId: approval.id,
            approvalIds: [approval.id],
          };
        }),
    }),

    request_finalize_tax_summary: tool({
      description:
        "[GERBANG HITL] Ajukan finalisasi Ringkasan Pajak ke Gerbang Persetujuan. Tidak pernah langsung memfinalisasi pajak.",
      parameters: z.object({
        periodId: z.string().uuid().optional(),
        rationale: z.string().min(3).max(600),
      }),
      execute: async (args) =>
        recordToolExecution(
          rec,
          "request_finalize_tax_summary",
          "HITL_GATED",
          args,
          async () => {
            const { approvalRequest, taxSummary } = await requestFinalizeTaxSummary(
              entityId,
              {
                periodId: args.periodId,
                requestedBy: AGENT_ACTOR,
                rationale: args.rationale,
              },
            );
            return {
              result: {
                status: approvalRequest.status,
                taxSummaryStatus: taxSummary.status,
                approvalRequestId: approvalRequest.id,
                message:
                  "Pengajuan finalisasi Ringkasan Pajak masuk ke Gerbang Persetujuan. Status pajak tetap PENDING_APPROVAL.",
              },
              outcome: {
                status: approvalRequest.status,
                taxSummaryId: taxSummary.id,
                taxSummaryStatus: taxSummary.status,
                approvalRequestId: approvalRequest.id,
              },
              outcomeSummary: `Pengajuan FINALIZE_TAX_SUMMARY (${approvalRequest.status}) dibuat di Gerbang Persetujuan.`,
              targetType: "APPROVAL_REQUEST",
              targetId: approvalRequest.id,
              approvalIds: [approvalRequest.id],
            };
          },
        ),
    }),
  };
}

function buildReversalLines(entry: JournalEntry) {
  return entry.lines.map((line) => ({
    accountId: line.accountId,
    debit: line.credit,
    credit: line.debit,
    memo: `Koreksi pembalik ${entry.entryNumber}: ${line.memo || line.accountName}`.slice(0, 280),
  }));
}

async function findExistingPendingApproval(
  entityId: string,
  requestType: "CORRECTION_JOURNAL" | "CLOSE_PERIOD" | "FINALIZE_TAX_SUMMARY",
  target: { originalJournalId?: string; periodId?: string },
): Promise<string | null> {
  if (requestType === "CORRECTION_JOURNAL" && target.originalJournalId) {
    const res = await query<{ id: string }>(
      `SELECT a.id
       FROM approval_requests a
       JOIN journal_entries j ON j.id = a.target_journal_entry_id
       WHERE a.entity_id = $1
         AND a.request_type = 'CORRECTION_JOURNAL'
         AND a.status = 'PENDING'
         AND j.reverses_entry_id = $2
       LIMIT 1`,
      [entityId, target.originalJournalId],
    );
    return res.rows[0]?.id ?? null;
  }
  const res = await query<{ id: string }>(
    `SELECT id
     FROM approval_requests
     WHERE entity_id = $1
       AND request_type = $2
       AND status = 'PENDING'
       AND ($3::uuid IS NULL OR target_period_id = $3)
     LIMIT 1`,
    [entityId, requestType, target.periodId ?? null],
  );
  return res.rows[0]?.id ?? null;
}

function buildStubPlanSteps(instruction: string): string[] {
  const lower = instruction.toLowerCase();
  if (lower.includes("koreksi") || lower.includes("perbaiki")) {
    return [
      "Muat Daftar Akun dan deteksi Anomali aktif pada Buku Besar.",
      "Identifikasi Jurnal Terposting yang perlu dibuatkan Jurnal Koreksi.",
      "Ajukan usulan Jurnal Koreksi ke Gerbang Persetujuan (HITL).",
    ];
  }
  if (lower.includes("tutup buku") || lower.includes("close period")) {
    return [
      "Muat Daftar Akun dan cek kelengkapan Anomali periode berjalan.",
      "Susun Laporan Keuangan SAK EMKM dan Ringkasan Pajak awal.",
      "Ajukan Tutup Buku Periode Akuntansi ke Gerbang Persetujuan (HITL).",
    ];
  }
  if (lower.includes("finalisasi") && lower.includes("pajak")) {
    return [
      "Hitung Ringkasan Pajak awal secara deterministik dari Buku Besar.",
      "Cari sitasi regulasi perpajakan terkait (PP 55/2022 / UU HPP).",
      "Ajukan finalisasi Ringkasan Pajak ke Gerbang Persetujuan (HITL).",
    ];
  }
  if (
    (lower.includes("pajak") ||
      lower.includes("regulasi") ||
      lower.includes("pp 55") ||
      lower.includes("ppn")) &&
    !lower.includes("nota") &&
    !lower.includes("rekonsiliasi") &&
    !lower.includes("proses")
  ) {
    return [
      "Hitung Ringkasan Pajak awal untuk Periode Akuntansi aktif.",
      "Cari dasar hukum di basis pengetahuan PP 55/2022, UU HPP, dan PMK PPN.",
    ];
  }
  return [
    "Muat Daftar Akun SAK EMKM dan periksa Dokumen Sumber yang belum diekstrak.",
    "Deteksi duplikat Dokumen Sumber, parse/rekonsiliasi Mutasi Bank, dan jalankan 5 kelas deteksi Anomali.",
    "Buat Draf Jurnal double-entry untuk Dokumen Sumber valid yang belum dijurnal (lewati duplikat).",
    "Ajukan Draf Jurnal ke Gerbang Persetujuan (berhenti menunggu konfirmasi akuntan).",
    "Hitung Laporan Keuangan deterministik, Ringkasan Pajak, dan rujukan regulasi.",
  ];
}

function buildChatPlanSteps(
  instruction: string,
  attachedDocuments: SourceDocument[],
): string[] {
  const steps: string[] = [];
  if (attachedDocuments.length > 0) {
    const hasBank = attachedDocuments.some((d) => d.documentType === "BANK_STATEMENT");
    const hasNonBank = attachedDocuments.some((d) => d.documentType !== "BANK_STATEMENT");
    if (hasNonBank) {
      steps.push("Periksa Dokumen Sumber terlampir, hasil OCR, dan cek potensi duplikasi.");
    }
    if (hasBank) {
      steps.push("Parse Mutasi Bank terlampir dan jalankan Rekonsiliasi Bank.");
    }
  }
  const lower = instruction.toLowerCase();
  if (lower.includes("koreksi") || lower.includes("perbaiki") || lower.includes("balik")) {
    steps.push("Siapkan usulan Jurnal Koreksi di Gerbang Persetujuan (HITL).");
  } else if (lower.includes("tutup buku") || lower.includes("close period") || lower.includes("kunci periode")) {
    steps.push("Periksa Laporan Keuangan & Anomali lalu ajukan Tutup Buku (HITL).");
  } else if (
    (lower.includes("finalisasi") && lower.includes("pajak")) ||
    lower.includes("kunci pajak")
  ) {
    steps.push("Hitung Ringkasan Pajak & ajukan finalisasi ke Gerbang Persetujuan (HITL).");
  } else if (
    lower.includes("pajak") ||
    lower.includes("pph") ||
    lower.includes("ppn") ||
    lower.includes("regulasi") ||
    lower.includes("pp 55") ||
    lower.includes("uu hpp")
  ) {
    steps.push("Hitung Ringkasan Pajak deterministik dan cari sitasi regulasi terkait.");
  } else if (
    lower.includes("anomali") ||
    lower.includes("rekonsiliasi") ||
    lower.includes("mutasi") ||
    lower.includes("selisih") ||
    lower.includes("duplikat")
  ) {
    steps.push("Jalankan Rekonsiliasi Bank dan deteksi 5 kelas Anomali.");
  } else if (
    lower.includes("kas") ||
    lower.includes("saldo") ||
    lower.includes("laba") ||
    lower.includes("rugi") ||
    lower.includes("neraca") ||
    lower.includes("laporan") ||
    lower.includes("omzet") ||
    lower.includes("aset") ||
    lower.includes("beban") ||
    lower.includes("pendapatan")
  ) {
    steps.push("Susun Laporan Keuangan SAK EMKM dari Buku Besar.");
  } else if (attachedDocuments.length === 0) {
    steps.push("Baca konteks Entitas, Daftar Akun, dan Buku Besar terbaru.");
  }
  if (
    attachedDocuments.some((d) => d.documentType !== "BANK_STATEMENT") &&
    !lower.includes("draf saja") &&
    !lower.includes("jangan ajukan")
  ) {
    steps.push("Buat Draf Jurnal seimbang dan ajukan ke Gerbang Persetujuan (HITL).");
  }
  return steps.length > 0
    ? steps
    : ["Tinjau Buku Besar dan siapkan jawaban terverifikasi."];
}

async function runDeterministicChatTurn(params: {
  entityId: string;
  instruction: string;
  attachedDocuments: SourceDocument[];
  activePeriodId?: string | null;
  currentRoute?: string | null;
  tools: ReturnType<typeof buildAgentTools>;
  rec: ToolRecorderContext;
  onTextDelta?: (delta: string) => void;
}): Promise<{ planSteps: string[]; summary: string }> {
  const {
    entityId,
    instruction,
    attachedDocuments,
    activePeriodId,
    currentRoute,
    tools,
    rec,
    onTextDelta,
  } = params;
  const lower = instruction.toLowerCase();
  const planSteps = buildChatPlanSteps(instruction, attachedDocuments);

  rec.onEvent?.({ type: "plan", runId: rec.runId, steps: planSteps });
  await query(
    `UPDATE agent_runs SET plan_steps = $1::jsonb WHERE id = $2`,
    [JSON.stringify(planSteps), rec.runId],
  );

  const ctx = await getEntityContext(entityId);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);
  const selectedPeriod =
    (activePeriodId
      ? ctx.periods.find((p) => p.id === activePeriodId)
      : undefined) ??
    ctx.periods.find((p) => p.status === "TERBUKA") ??
    ctx.periods[0];
  const openPeriod =
    (selectedPeriod?.status === "TERBUKA" ? selectedPeriod : undefined) ??
    ctx.periods.find((p) => p.status === "TERBUKA") ??
    selectedPeriod;
  const execOpts = { toolCallId: "chat-stub", messages: [] };
  const replySections: string[] = [];

  if (currentRoute) {
    replySections.push(
      `Konteks aktif: **${ctx.entity.name}** (${ctx.entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"}) · Periode **${selectedPeriod?.label ?? "-"}** · Layar \`${currentRoute}\`.`,
    );
  }

  // 1. Handle attached Dokumen Sumber in the same turn
  let handledAttachmentDraft = false;
  if (attachedDocuments.length > 0) {
    const accountsByCode = new Map(ctx.accounts.map((a) => [a.code, a]));
    const bankDocs = attachedDocuments.filter((d) => d.documentType === "BANK_STATEMENT");
    const nonBankDocs = attachedDocuments.filter((d) => d.documentType !== "BANK_STATEMENT");

    if (bankDocs.length > 0) {
      const bankLines: string[] = [];
      for (const bankDoc of bankDocs) {
        const parsed = await tools.parse_bank_statement.execute(
          { documentId: bankDoc.id },
          execOpts,
        );
        const countText =
          typeof parsed.parsedCount === "number"
            ? `${parsed.parsedCount} baris Mutasi Bank baru diparse`
            : `${parsed.totalMutations ?? 0} baris Mutasi Bank siap direkonsiliasi`;
        bankLines.push(`- **${bankDoc.fileName}**: ${countText}.`);
      }
      const recon = await tools.reconcile_bank_mutations.execute({}, execOpts);
      replySections.push(
        [
          "### Mutasi Bank Terlampir",
          ...bankLines,
          `Hasil Rekonsiliasi Bank: **${recon.matched}** cocok, **${recon.mismatched}** selisih, **${recon.unmatched}** belum cocok (total ${recon.total} mutasi).`,
        ].join("\n"),
      );
    }

    if (nonBankDocs.length > 0) {
      await tools.list_chart_of_accounts.execute({}, execOpts);
      const refreshedDocs: SourceDocument[] = [];
      for (const doc of nonBankDocs) {
        if (doc.status === "UPLOADED") {
          await tools.extract_source_document.execute({ documentId: doc.id }, execOpts);
        }
        const allDocs = await listSourceDocuments(entityId);
        const updated = allDocs.find((d) => d.id === doc.id) ?? doc;
        refreshedDocs.push(updated);
      }

      const dupResult = await tools.check_duplicate_documents.execute({}, execOpts);
      const existingJournals = await listJournalEntries(entityId);
      const journaledDocIds = new Set(
        existingJournals
          .map((j) => j.sourceDocumentId)
          .filter((id): id is string => Boolean(id)),
      );
      const createdDraftIds: string[] = [];
      const docSummaryLines: string[] = [];
      const shouldOnlyDraft =
        lower.includes("draf saja") || lower.includes("jangan ajukan");

      for (const doc of refreshedDocs) {
        const ex = doc.extractedData;
        const pct = Math.round((doc.confidenceScore ?? 0) * 100);
        if (!ex) {
          docSummaryLines.push(`- **${doc.fileName}** (status: ${doc.status})`);
          continue;
        }
        const lowNote =
          ex.lowConfidenceFields.length > 0
            ? ` · Bidang perlu dicek: ${ex.lowConfidenceFields.join(", ")}`
            : "";
        docSummaryLines.push(
          `- **${doc.fileName}** — Pemasok: **${ex.vendor}**, Tanggal: ${ex.documentDate}, Total: **${formatRp(ex.totalAmount)}** (keyakinan ${pct}%${lowNote}).`,
        );

        if (
          openPeriod &&
          openPeriod.status === "TERBUKA" &&
          !journaledDocIds.has(doc.id)
        ) {
          const lines = buildDraftLinesForDocument({
            doc,
            taxStatus: ctx.entity.taxStatus,
            accountsByCode,
            fallbackAccounts: ctx.accounts,
          });
          if (lines) {
            const docDate = ex.documentDate;
            const entryDate =
              docDate >= openPeriod.startDate && docDate <= openPeriod.endDate
                ? docDate
                : openPeriod.endDate;
            const created = await tools.create_draft_journal.execute(
              {
                periodId: openPeriod.id,
                entryDate,
                description: `Beban ${ex.vendor} (${ex.invoiceNumber || doc.fileName})`.slice(0, 280),
                rationale: `Dibuat dari lampiran Percakapan Agen: ${doc.fileName} (keyakinan ${pct}%).`,
                sourceDocumentId: doc.id,
                lines,
              },
              execOpts,
            );
            createdDraftIds.push(created.journalId);
            handledAttachmentDraft = true;
            docSummaryLines.push(
              `  - Draf Jurnal **${created.entryNumber}** seimbang (${formatRp(created.totalDebit)}) telah disiapkan.`,
            );
          }
        }
      }

      if (createdDraftIds.length > 0 && !shouldOnlyDraft) {
        await tools.request_post_journals.execute(
          {
            journalEntryIds: createdDraftIds,
            rationale:
              "Pengajuan posting Draf Jurnal dari Dokumen Sumber yang dilampirkan di Percakapan Agen.",
          },
          execOpts,
        );
        docSummaryLines.push(
          "- Status: menunggu keputusan Anda di **Gerbang Persetujuan** (`PENDING`). Buku Besar belum berubah.",
        );
      }
      if (dupResult.duplicateCount > 0) {
        docSummaryLines.push(
          `- Peringatan: terdeteksi **${dupResult.duplicateCount}** potensi duplikat Dokumen Sumber.`,
        );
      }

      replySections.push(
        ["### Bukti Dokumen Sumber Terlampir", ...docSummaryLines].join("\n"),
      );
    }
  }

  // 2. Handle explicit HITL state-mutating requests (always pause at Gerbang Persetujuan)
  if (lower.includes("koreksi") || lower.includes("perbaiki") || lower.includes("balik")) {
    await tools.detect_ledger_anomalies.execute({}, execOpts);
    const posted = await listJournalEntries(entityId, "POSTED");
    const target = posted[0];
    if (target && openPeriod && openPeriod.status === "TERBUKA") {
      const existingCorrectionId = await findExistingPendingApproval(
        entityId,
        "CORRECTION_JOURNAL",
        { originalJournalId: target.id },
      );
      if (existingCorrectionId) {
        rec.pendingApprovalIds.add(existingCorrectionId);
        replySections.push(
          `### Usulan Jurnal Koreksi\nPengajuan **Jurnal Koreksi** atas **${target.entryNumber}** sudah ada di **Gerbang Persetujuan** (\`PENDING\`). Tidak ada duplikat baru yang dibuat.`,
        );
      } else {
        await tools.request_correction_journal.execute(
          {
            originalJournalId: target.id,
            periodId: openPeriod.id,
            entryDate: openPeriod.endDate,
            description: `Koreksi pembalik atas ${target.entryNumber}`,
            rationale: instruction.slice(0, 500) || "Usulan Jurnal Koreksi dari Percakapan Agen.",
            lines: buildReversalLines(target),
          },
          execOpts,
        );
        replySections.push(
          `### Usulan Jurnal Koreksi\nJurnal Terposting **${target.entryNumber}** tetap tidak diubah (immutable). Usulan **Jurnal Koreksi** pembalik telah dikirim ke **Gerbang Persetujuan** berstatus \`PENDING\` untuk Anda tinjau.`,
        );
      }
    } else {
      replySections.push(
        "Belum ditemukan **Jurnal Terposting** pada **Periode Akuntansi** terbuka untuk dikoreksi.",
      );
    }
  } else if (
    lower.includes("tutup buku") ||
    lower.includes("close period") ||
    lower.includes("kunci periode")
  ) {
    await tools.detect_ledger_anomalies.execute({}, execOpts);
    const statements = await tools.generate_financial_statements.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    await tools.calculate_preliminary_tax.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    if (openPeriod && openPeriod.status === "TERBUKA") {
      const existingCloseId = await findExistingPendingApproval(
        entityId,
        "CLOSE_PERIOD",
        { periodId: openPeriod.id },
      );
      if (existingCloseId) {
        rec.pendingApprovalIds.add(existingCloseId);
        replySections.push(
          `### Pengajuan Tutup Buku (${openPeriod.label})\nPengajuan **Tutup Buku** untuk periode ini sudah berstatus \`PENDING\` di **Gerbang Persetujuan**. Tidak ada duplikat baru yang dibuat.`,
        );
      } else {
        await tools.request_close_period.execute(
          {
            periodId: openPeriod.id,
            rationale:
              instruction.slice(0, 500) || "Pengajuan Tutup Buku dari Percakapan Agen.",
          },
          execOpts,
        );
        replySections.push(
          `### Pengajuan Tutup Buku (${openPeriod.label})\nLaba Bersih: **${formatRp(statements.netIncome)}** · Total Aset: **${formatRp(statements.totalAssets)}** (${statements.isBalanced ? "Neraca Seimbang" : "Tidak Seimbang"}).\n\nPengajuan **Tutup Buku** telah masuk ke **Gerbang Persetujuan** berstatus \`PENDING\`. Periode tetap **Terbuka** sampai Anda menyetujuinya.`,
        );
      }
    } else {
      replySections.push(
        "Tidak ada **Periode Akuntansi** berstatus Terbuka yang perlu ditutup.",
      );
    }
  } else if (
    (lower.includes("finalisasi") && lower.includes("pajak")) ||
    lower.includes("kunci pajak")
  ) {
    const tax = await tools.calculate_preliminary_tax.execute(
      { periodId: selectedPeriod?.id },
      execOpts,
    );
    const reg = await tools.search_tax_regulation.execute(
      {
        query:
          ctx.entity.taxStatus === "PKP"
            ? "PPN PKP UU HPP"
            : "PPh Final UMKM PP 55 2022",
      },
      execOpts,
    );
    const existingTaxApprovalId = await findExistingPendingApproval(
      entityId,
      "FINALIZE_TAX_SUMMARY",
      { periodId: selectedPeriod?.id },
    );
    if (existingTaxApprovalId) {
      rec.pendingApprovalIds.add(existingTaxApprovalId);
      replySections.push(
        `### Pengajuan Finalisasi Ringkasan Pajak\nPengajuan finalisasi **Ringkasan Pajak** periode **${tax.periodLabel}** sudah berstatus \`PENDING\` di **Gerbang Persetujuan**. Tidak ada duplikat baru yang dibuat.`,
      );
    } else {
      await tools.request_finalize_tax_summary.execute(
        {
          periodId: selectedPeriod?.id,
          rationale:
            instruction.slice(0, 500) ||
            "Pengajuan finalisasi Ringkasan Pajak dari Percakapan Agen.",
        },
        execOpts,
      );
      replySections.push(
        `### Pengajuan Finalisasi Ringkasan Pajak\nPeriode **${tax.periodLabel}** · Pajak terutang: **${formatRp(tax.netTaxPayable)}** · Sitasi: ${reg.citations.map((c) => c.code).join(", ") || "-"}.\n\nPengajuan telah dikirim ke **Gerbang Persetujuan** (\`PENDING\`). Status pajak belum final sebelum disetujui.`,
      );
    }
  } else if (
    !handledAttachmentDraft &&
    (lower.includes("ajukan") ||
      lower.includes("posting") ||
      lower.includes("setujui"))
  ) {
    const draftsRes = await tools.list_journal_entries.execute(
      { status: "DRAFT" },
      execOpts,
    );
    if (draftsRes.count > 0) {
      const draftIds = draftsRes.entries.map((e) => e.id);
      await tools.request_post_journals.execute(
        {
          journalEntryIds: draftIds,
          rationale:
            instruction.slice(0, 500) ||
            "Pengajuan posting Draf Jurnal dari Percakapan Agen.",
        },
        execOpts,
      );
      replySections.push(
        `### Pengajuan Posting Draf Jurnal\n**${draftIds.length} Draf Jurnal** diajukan ke **Gerbang Persetujuan** (\`PENDING\`). Tidak ada jurnal yang diposting otomatis ke **Buku Besar**.`,
      );
    } else if (attachedDocuments.length === 0) {
      const statements = await tools.generate_financial_statements.execute(
        { periodId: selectedPeriod?.id },
        execOpts,
      );
      replySections.push(
        `Saat ini tidak ada **Draf Jurnal** baru yang menunggu diajukan. Posisi **${statements.periodLabel}**: Laba Bersih **${formatRp(statements.netIncome)}**, Total Aset **${formatRp(statements.totalAssets)}**.`,
      );
    }
  } else if (
    lower.includes("pajak") ||
    lower.includes("pph") ||
    lower.includes("ppn") ||
    lower.includes("regulasi") ||
    lower.includes("pp 55") ||
    lower.includes("uu hpp") ||
    lower.includes("omzet")
  ) {
    const tax = await tools.calculate_preliminary_tax.execute(
      { periodId: selectedPeriod?.id },
      execOpts,
    );
    const reg = await tools.search_tax_regulation.execute(
      {
        query:
          ctx.entity.taxStatus === "PKP"
            ? "PPN masukan keluaran UU HPP"
            : "PPh Final UMKM 0.5% PP 55/2022",
      },
      execOpts,
    );
    const citations = reg.citations
      .slice(0, 3)
      .map((c) => `- **${c.code}**: ${c.title}`)
      .join("\n");
    replySections.push(
      [
        `### Ringkasan Pajak (${tax.periodLabel})`,
        `- Rezim: **${tax.taxRegime === "PPN_PKP" ? "PPN PKP" : "PPh Final UMKM 0,5%"}**`,
        `- Status: **${tax.status}**`,
        `- Estimasi Pajak Terutang: **${formatRp(tax.netTaxPayable)}**`,
        citations ? `\n**Sitasi Regulasi:**\n${citations}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  } else if (
    lower.includes("anomali") ||
    lower.includes("rekonsiliasi") ||
    lower.includes("mutasi") ||
    lower.includes("selisih") ||
    lower.includes("duplikat")
  ) {
    const recon = await tools.reconcile_bank_mutations.execute({}, execOpts);
    const anom = await tools.detect_ledger_anomalies.execute({}, execOpts);
    const anomLines = anom.anomalies
      .slice(0, 4)
      .map((a) => `- [${a.severity}] ${a.title}`);
    replySections.push(
      [
        "### Rekonsiliasi Bank & Deteksi Anomali",
        `- Mutasi Bank: **${recon.matched}** cocok, **${recon.mismatched}** selisih, **${recon.unmatched}** belum cocok (total ${recon.total}).`,
        `- Anomali terbuka: **${anom.openCount}** dari ${anom.totalAnomalies} temuan.`,
        ...(anomLines.length > 0 ? ["", "**Sorotan Temuan:**", ...anomLines] : []),
      ].join("\n"),
    );
  } else if (
    lower.includes("akun") ||
    lower.includes("coa") ||
    lower.includes("daftar akun")
  ) {
    const coa = await tools.list_chart_of_accounts.execute({}, execOpts);
    const preview = coa.accounts
      .slice(0, 8)
      .map((a) => `- \`${a.code}\` ${a.name} (${a.category})`)
      .join("\n");
    replySections.push(
      `### Daftar Akun SAK EMKM\nTotal **${coa.accounts.length} akun aktif** untuk **${coa.entityName}**:\n${preview}${coa.accounts.length > 8 ? `\n- ...dan ${coa.accounts.length - 8} akun lainnya.` : ""}`,
    );
  } else if (
    lower.includes("dokumen") &&
    attachedDocuments.length === 0
  ) {
    const docsRes = await tools.list_source_documents.execute({}, execOpts);
    const preview = docsRes.documents
      .slice(0, 5)
      .map((d) => `- **${d.fileName}** (${d.documentType} · ${d.status})`)
      .join("\n");
    replySections.push(
      docsRes.count > 0
        ? `### Daftar Dokumen Sumber\nDitemukan **${docsRes.count} Dokumen Sumber**:\n${preview}`
        : "Belum ada **Dokumen Sumber** yang diunggah untuk Entitas ini.",
    );
  } else if (
    lower.includes("jurnal") &&
    !handledAttachmentDraft &&
    attachedDocuments.length === 0
  ) {
    const jRes = await tools.list_journal_entries.execute({ limit: 10 }, execOpts);
    const preview = jRes.entries
      .slice(0, 5)
      .map(
        (e) =>
          `- \`${e.entryNumber}\` ${e.description} — **${formatRp(e.totalDebit)}** (${e.status})`,
      )
      .join("\n");
    replySections.push(
      `### Ringkasan Jurnal (${jRes.totalAvailable} entri)\n${preview || "Belum ada jurnal pada Entitas ini."}`,
    );
  } else if (
    attachedDocuments.length === 0 ||
    lower.includes("kas") ||
    lower.includes("saldo") ||
    lower.includes("laba") ||
    lower.includes("rugi") ||
    lower.includes("neraca") ||
    lower.includes("laporan") ||
    lower.includes("aset") ||
    lower.includes("beban") ||
    lower.includes("pendapatan")
  ) {
    const statements = await tools.generate_financial_statements.execute(
      { periodId: selectedPeriod?.id },
      execOpts,
    );
    await tools.list_accounting_periods.execute({}, execOpts);
    replySections.push(
      [
        `### Ringkasan Laporan Keuangan (${statements.periodLabel})`,
        `- Saldo Kas/Bank Terposting: **${formatRp(ctx.cashBalance)}**`,
        `- Laba Bersih: **${formatRp(statements.netIncome)}**`,
        `- Total Aset: **${formatRp(statements.totalAssets)}**`,
        `- Total Liabilitas & Ekuitas: **${formatRp(statements.totalLiabilitiesAndEquity)}**`,
        `- Status Neraca: **${statements.isBalanced ? "Seimbang" : "Tidak Seimbang"}**`,
        `- Gerbang Persetujuan menunggu: **${ctx.pendingApprovalCount}** · Anomali terbuka: **${ctx.openAnomalyCount}**`,
      ].join("\n"),
    );
  }

  const finalText = replySections.join("\n\n").trim();
  if (onTextDelta && finalText) {
    const chunks = finalText.match(/.{1,48}(\s|$)|\S+/g) ?? [finalText];
    for (const chunk of chunks) {
      onTextDelta(chunk);
    }
  }
  return {
    planSteps,
    summary: finalText,
  };
}

export interface RunAgentOptions {
  triggerMode?: AgentRunTriggerMode;
  instruction?: string;
  actor?: string;
  chatMode?: boolean;
  conversationHistoryPrompt?: string;
  attachedDocuments?: SourceDocument[];
  currentRoute?: string | null;
  activePeriodId?: string | null;
  onEvent?: (event: AgentStreamEvent) => void;
  onTextDelta?: (delta: string) => void;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
}

async function runDeterministicStubWorkflow(params: {
  entityId: string;
  instruction: string;
  tools: ReturnType<typeof buildAgentTools>;
  rec: ToolRecorderContext;
}): Promise<{ planSteps: string[]; summary: string }> {
  const { entityId, instruction, tools, rec } = params;
  const lower = instruction.toLowerCase();
  const planSteps = buildStubPlanSteps(instruction);

  rec.onEvent?.({ type: "plan", runId: rec.runId, steps: planSteps });
  await query(
    `UPDATE agent_runs SET plan_steps = $1::jsonb WHERE id = $2`,
    [JSON.stringify(planSteps), rec.runId],
  );

  const ctx = await getEntityContext(entityId);
  if (!ctx) throw new LedgerError("Entitas tidak ditemukan", 404);
  const openPeriod = ctx.periods.find((p) => p.status === "TERBUKA") ?? ctx.periods[0];
  const execOpts = { toolCallId: "stub", messages: [] };

  // Branch 1: Correction journal request
  if (lower.includes("koreksi") || lower.includes("perbaiki")) {
    await tools.list_chart_of_accounts.execute({}, execOpts);
    await tools.detect_ledger_anomalies.execute({}, execOpts);
    const posted = await listJournalEntries(entityId, "POSTED");
    const target = posted[0];
    if (target && openPeriod && openPeriod.status === "TERBUKA") {
      const existingCorrectionId = await findExistingPendingApproval(
        entityId,
        "CORRECTION_JOURNAL",
        { originalJournalId: target.id },
      );
      if (existingCorrectionId) {
        rec.pendingApprovalIds.add(existingCorrectionId);
        return {
          planSteps,
          summary: `Pengajuan Jurnal Koreksi atas ${target.entryNumber} sudah menunggu (PENDING) di Gerbang Persetujuan.`,
        };
      }
      await tools.request_correction_journal.execute(
        {
          originalJournalId: target.id,
          periodId: openPeriod.id,
          entryDate: openPeriod.endDate,
          description: `Koreksi pembalik atas ${target.entryNumber}`,
          rationale: instruction.slice(0, 500),
          lines: buildReversalLines(target),
        },
        execOpts,
      );
      return {
        planSteps,
        summary: `Usulan Jurnal Koreksi atas ${target.entryNumber} diajukan ke Gerbang Persetujuan. Jurnal Terposting lama tetap tidak berubah.`,
      };
    }
    return {
      planSteps,
      summary: "Tidak ada Jurnal Terposting yang dapat dikoreksi pada periode terbuka.",
    };
  }

  // Branch 2: Close period request
  if (lower.includes("tutup buku") || lower.includes("close period")) {
    await tools.list_chart_of_accounts.execute({}, execOpts);
    await tools.detect_ledger_anomalies.execute({}, execOpts);
    await tools.generate_financial_statements.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    await tools.calculate_preliminary_tax.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    if (openPeriod && openPeriod.status === "TERBUKA") {
      const existingCloseId = await findExistingPendingApproval(
        entityId,
        "CLOSE_PERIOD",
        { periodId: openPeriod.id },
      );
      if (existingCloseId) {
        rec.pendingApprovalIds.add(existingCloseId);
        return {
          planSteps,
          summary: `Pengajuan Tutup Buku periode ${openPeriod.label} sudah menunggu (PENDING) di Gerbang Persetujuan.`,
        };
      }
      await tools.request_close_period.execute(
        {
          periodId: openPeriod.id,
          rationale: instruction.slice(0, 500),
        },
        execOpts,
      );
      return {
        planSteps,
        summary: `Pengajuan Tutup Buku periode ${openPeriod.label} diajukan ke Gerbang Persetujuan. Status periode tetap Terbuka sampai disetujui akuntan.`,
      };
    }
    return {
      planSteps,
      summary: "Tidak ada Periode Akuntansi Terbuka yang perlu ditutup.",
    };
  }

  // Branch 3: Finalize tax summary request
  if (lower.includes("finalisasi") && lower.includes("pajak")) {
    await tools.calculate_preliminary_tax.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    await tools.search_tax_regulation.execute(
      {
        query: ctx.entity.taxStatus === "PKP" ? "PPN PKP UU HPP" : "PPh Final UMKM PP 55 2022",
      },
      execOpts,
    );
    const existingTaxApprovalId = await findExistingPendingApproval(
      entityId,
      "FINALIZE_TAX_SUMMARY",
      { periodId: openPeriod?.id },
    );
    if (existingTaxApprovalId) {
      rec.pendingApprovalIds.add(existingTaxApprovalId);
      return {
        planSteps,
        summary:
          "Pengajuan finalisasi Ringkasan Pajak sudah menunggu (PENDING) di Gerbang Persetujuan.",
      };
    }
    await tools.request_finalize_tax_summary.execute(
      {
        periodId: openPeriod?.id,
        rationale: instruction.slice(0, 500),
      },
      execOpts,
    );
    return {
      planSteps,
      summary:
        "Ringkasan Pajak dihitung dan pengajuan finalisasi dikirim ke Gerbang Persetujuan. Pajak belum berstatus Final.",
    };
  }

  // Branch 4: Tax/regulation lookup only
  if (
    (lower.includes("pajak") ||
      lower.includes("regulasi") ||
      lower.includes("pp 55") ||
      lower.includes("ppn")) &&
    !lower.includes("nota") &&
    !lower.includes("rekonsiliasi") &&
    !lower.includes("proses")
  ) {
    await tools.calculate_preliminary_tax.execute(
      { periodId: openPeriod?.id },
      execOpts,
    );
    await tools.search_tax_regulation.execute(
      {
        query:
          ctx.entity.taxStatus === "PKP"
            ? "PPN masukan keluaran UU HPP"
            : "PPh Final UMKM 0.5% PP 55/2022",
      },
      execOpts,
    );
    return {
      planSteps,
      summary: "Ringkasan Pajak dan rujukan regulasi perpajakan berhasil disusun.",
    };
  }

  // Default Branch: Full end-to-end Agen Pembukuan workflow
  await tools.list_chart_of_accounts.execute({}, execOpts);

  let docs = await listSourceDocuments(entityId);
  for (const doc of docs) {
    if (doc.documentType !== "BANK_STATEMENT" && doc.status === "UPLOADED") {
      await tools.extract_source_document.execute({ documentId: doc.id }, execOpts);
    }
  }

  await tools.check_duplicate_documents.execute({}, execOpts);

  docs = await listSourceDocuments(entityId);
  const unparsedBanks = docs.filter(
    (d) => d.documentType === "BANK_STATEMENT" && d.status === "UPLOADED",
  );
  if (unparsedBanks.length > 0) {
    for (const bankDoc of unparsedBanks) {
      await tools.parse_bank_statement.execute(
        { documentId: bankDoc.id },
        execOpts,
      );
    }
  } else {
    await tools.parse_bank_statement.execute({}, execOpts);
  }

  await tools.reconcile_bank_mutations.execute({}, execOpts);
  await tools.detect_ledger_anomalies.execute({}, execOpts);

  // Create draft journals for valid, non-duplicate extracted source documents not yet journaled
  const existingJournals = await listJournalEntries(entityId);
  const journaledDocIds = new Set(
    existingJournals
      .map((j) => j.sourceDocumentId)
      .filter((id): id is string => Boolean(id)),
  );
  const seenHashes = new Set<string>();
  const accountsByCode = new Map(ctx.accounts.map((a) => [a.code, a]));
  const createdDraftIds: string[] = [];

  if (openPeriod && openPeriod.status === "TERBUKA") {
    const docsOldestFirst = [...docs].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    for (const doc of docsOldestFirst) {
      if (doc.documentType === "BANK_STATEMENT") continue;
      if (!doc.extractedData) continue;
      if (seenHashes.has(doc.contentHash)) continue; // skip duplicate document
      seenHashes.add(doc.contentHash);
      if (journaledDocIds.has(doc.id)) continue;

      const lines = buildDraftLinesForDocument({
        doc,
        taxStatus: ctx.entity.taxStatus,
        accountsByCode,
        fallbackAccounts: ctx.accounts,
      });
      if (!lines) continue;

      const docDate = doc.extractedData.documentDate;
      const entryDate =
        docDate >= openPeriod.startDate && docDate <= openPeriod.endDate
          ? docDate
          : openPeriod.endDate;

      const created = await tools.create_draft_journal.execute(
        {
          periodId: openPeriod.id,
          entryDate,
          description: `Beban ${doc.extractedData.vendor} (${doc.extractedData.invoiceNumber || doc.fileName})`.slice(0, 280),
          rationale: `Dibuat otomatis oleh Agen Pembukuan dari ${doc.fileName} (keyakinan ${Math.round((doc.confidenceScore ?? 0) * 100)}%).`,
          sourceDocumentId: doc.id,
          lines,
        },
        execOpts,
      );
      createdDraftIds.push(created.journalId);
    }
  }

  // Include any unsubmitted DRAFT journals already waiting
  const draftJournals = existingJournals.filter(
    (j) => j.status === "DRAFT" && !createdDraftIds.includes(j.id),
  );
  const toSubmit = [...createdDraftIds, ...draftJournals.map((j) => j.id)];

  if (toSubmit.length > 0) {
    await tools.request_post_journals.execute(
      {
        journalEntryIds: toSubmit,
        rationale:
          "Pengajuan posting Draf Jurnal hasil ekstraksi Agen Pembukuan ke Gerbang Persetujuan.",
      },
      execOpts,
    );
  }

  await tools.generate_financial_statements.execute(
    { periodId: openPeriod?.id },
    execOpts,
  );
  await tools.calculate_preliminary_tax.execute(
    { periodId: openPeriod?.id },
    execOpts,
  );
  await tools.search_tax_regulation.execute(
    {
      query:
        ctx.entity.taxStatus === "PKP"
          ? "PPN PKP UU HPP SAK EMKM"
          : "PPh Final UMKM PP 55/2022 SAK EMKM",
    },
    execOpts,
  );

  if (rec.pendingApprovalIds.size > 0) {
    return {
      planSteps,
      summary: `Agen Pembukuan selesai menjalankan analisis dan mengajukan ${rec.pendingApprovalIds.size} item ke Gerbang Persetujuan. Buku Besar belum diubah hingga akuntan menyetujui.`,
    };
  }
  return {
    planSteps,
    summary:
      "Agen Pembukuan menyelesaikan rekonsiliasi, deteksi Anomali, Laporan Keuangan, dan Ringkasan Pajak tanpa item baru di Gerbang Persetujuan.",
  };
}

export async function runAgentOrchestrator(
  entityId: string,
  options: RunAgentOptions = {},
): Promise<AgentRun> {
  await ensureDemoSeeded();
  const ctx = await getEntityContext(entityId);
  if (!ctx) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }

  const triggerMode: AgentRunTriggerMode = options.triggerMode ?? "WORKFLOW";
  const instruction =
    options.instruction?.trim() || DEFAULT_WORKFLOW_INSTRUCTION;
  const adapter = getGeminiAdapter();
  const initialAdapterMode: "LIVE" | "STUB" = adapter.isStub ? "STUB" : "LIVE";
  const resolvedModelId = adapter.isStub
    ? "stub-deterministic"
    : (adapter.modelId?.trim() || resolveGeminiModelId());
  const timeoutMs = resolveAgentTimeoutMs(options.timeoutMs);
  const maxRetries = resolveAgentMaxRetries(options.maxRetries);

  const runActor = options.actor?.trim() || AGENT_ACTOR;
  const createRes = await query<AgentRunRow>(
    `INSERT INTO agent_runs (
       entity_id, trigger_mode, instruction, adapter_mode, model_id, status, actor
     )
     VALUES ($1, $2, $3, $4, $5, 'RUNNING', $6)
     RETURNING *`,
    [
      entityId,
      triggerMode,
      instruction,
      initialAdapterMode,
      resolvedModelId,
      runActor,
    ],
  );
  const runId = createRes.rows[0].id;
  const runStartedAtMs = Date.now();
  logAgentEvent("agent.run.started", {
    runId,
    entityId,
    triggerMode,
    adapterMode: initialAdapterMode,
    modelId: resolvedModelId,
    chatMode: Boolean(options.chatMode),
  });

  options.onEvent?.({
    type: "run_started",
    runId,
    triggerMode,
    instruction,
    adapterMode: initialAdapterMode,
    modelId: resolvedModelId,
  });

  let stepCounter = 0;
  const rec: ToolRecorderContext = {
    runId,
    entityId,
    onEvent: options.onEvent,
    recordedCalls: [],
    pendingApprovalIds: new Set<string>(),
    nextStep: () => {
      stepCounter += 1;
      return stepCounter;
    },
  };

  const tools = buildAgentTools(rec);

  try {
    let finalAdapterMode: "LIVE" | "STUB" = initialAdapterMode;
    let fallbackUsed = false;
    let fallbackReason: string | null = null;
    let planSteps: string[] = [];
    let summary = "";

    if (adapter.isStub) {
      if (options.chatMode) {
        const chatResult = await runDeterministicChatTurn({
          entityId,
          instruction,
          attachedDocuments: options.attachedDocuments ?? [],
          activePeriodId: options.activePeriodId,
          currentRoute: options.currentRoute,
          tools,
          rec,
          onTextDelta: options.onTextDelta,
        });
        planSteps = chatResult.planSteps;
        summary = chatResult.summary;
      } else {
        const stubResult = await runDeterministicStubWorkflow({
          entityId,
          instruction,
          tools,
          rec,
        });
        planSteps = stubResult.planSteps;
        summary = stubResult.summary;
      }
    } else {
      const deadlineAt = Date.now() + timeoutMs;
      try {
        const [docs, journals] = await Promise.all([
          listSourceDocuments(entityId),
          listJournalEntries(entityId),
        ]);
        const planningSnapshot = {
          entityName: ctx.entity.name,
          taxStatus: ctx.entity.taxStatus,
          taxpayerType: ctx.entity.taxpayerType,
          openPeriods: ctx.periods.map((p) => ({
            label: p.label,
            startDate: p.startDate,
            endDate: p.endDate,
            status: p.status,
          })),
          uploadedDocumentCount: docs.filter((d) => d.status === "UPLOADED").length,
          extractedDocumentCount: docs.filter((d) => d.status === "EXTRACTED").length,
          draftJournalCount: journals.filter((j) => j.status === "DRAFT").length,
          postedJournalCount: journals.filter((j) => j.status === "POSTED").length,
          pendingApprovalCount: ctx.pendingApprovalCount,
          openAnomalyCount: ctx.openAnomalyCount,
          cashBalance: ctx.cashBalance,
        };

        const systemPrompt = buildAgentSystemPrompt(ctx);
        const contextExtras: string[] = [];
        if (options.currentRoute) {
          contextExtras.push(`Layar saat ini: ${options.currentRoute}`);
        }
        if (options.activePeriodId) {
          const p = ctx.periods.find((item) => item.id === options.activePeriodId);
          if (p) contextExtras.push(`Periode aktif pengguna: ${p.label} (${p.startDate} s.d. ${p.endDate}, ${p.status})`);
        }
        if (options.attachedDocuments && options.attachedDocuments.length > 0) {
          const docLines = options.attachedDocuments.map(
            (d) =>
              `- id=${d.id} file="${d.fileName}" tipe=${d.documentType} status=${d.status} vendor="${d.extractedData?.vendor ?? "-"}" total=${d.extractedData?.totalAmount ?? 0}`,
          );
          contextExtras.push(
            `Dokumen Sumber terlampir pada giliran ini:\n${wrapUntrustedText("attached_documents", docLines.join("\n"))}`,
          );
        }
        if (options.conversationHistoryPrompt?.trim()) {
          contextExtras.push(
            `Riwayat Percakapan Agen sebelumnya:\n${wrapUntrustedText("conversation_history", options.conversationHistoryPrompt)}`,
          );
        }
        const liveInstructionPrompt = [
          ...contextExtras,
          wrapUntrustedText("user_instruction", instruction),
        ].join("\n\n");

        const planResult = await withTimeoutAndRetry(
          ({ signal }) =>
            adapter.generateStructured({
              system: systemPrompt,
              prompt: buildDynamicPlanPrompt(planningSnapshot, instruction),
              schema: dynamicPlanSchema,
              fallback: { steps: [] },
              abortSignal: signal,
            }),
          {
            timeoutMs,
            maxRetries,
            baseDelayMs: options.retryBaseDelayMs,
            deadlineAt,
          },
        );
        if (planResult.steps.length === 0) {
          throw new Error(
            "Perencanaan dinamis mengembalikan langkah kosong; mengaktifkan fallback deterministik.",
          );
        }
        planSteps = planResult.steps;
        options.onEvent?.({ type: "plan", runId, steps: planSteps });
        await query(
          `UPDATE agent_runs SET plan_steps = $1::jsonb WHERE id = $2`,
          [JSON.stringify(planSteps), runId],
        );

        const result = await withTimeoutAndRetry(
          ({ signal }) =>
            adapter.runAgentLoop({
              system: systemPrompt,
              prompt: liveInstructionPrompt,
              tools,
              maxSteps: 12,
              abortSignal: signal,
            }),
          {
            timeoutMs,
            maxRetries,
            baseDelayMs: options.retryBaseDelayMs,
            deadlineAt,
          },
        );

        summary =
          result.text.trim() ||
          (rec.pendingApprovalIds.size > 0
            ? `Agen Pembukuan berhenti di Gerbang Persetujuan (${rec.pendingApprovalIds.size} pengajuan PENDING).`
            : "Agen Pembukuan selesai menjalankan instruksi.");
        if (options.onTextDelta && summary) {
          const chunks = summary.match(/.{1,48}(\s|$)|\S+/g) ?? [summary];
          for (const chunk of chunks) {
            options.onTextDelta(chunk);
          }
        }
      } catch (liveErr) {
        fallbackUsed = true;
        finalAdapterMode = "STUB";
        fallbackReason = sanitizeProviderErrorMessage(liveErr);
        logAgentEvent(
          "agent.run.fallback_activated",
          {
            runId,
            entityId,
            modelId: resolvedModelId,
            reason: fallbackReason,
          },
          "warn",
        );

        options.onEvent?.({
          type: "fallback_activated",
          runId,
          adapterMode: "STUB",
          reason: fallbackReason,
        });

        await withTransaction(async (client) => {
          await client.query(
            `UPDATE agent_runs
             SET adapter_mode = 'STUB',
                 fallback_used = TRUE,
                 fallback_reason = $1
             WHERE id = $2`,
            [fallbackReason, runId],
          );
          await writeAuditLog(client, {
            entityId,
            actor: AGENT_ACTOR,
            action: "AGENT_FALLBACK_ACTIVATED",
            targetType: "AGENT_RUN",
            targetId: runId,
            rationale: `Fallback ke mode deterministik karena inferensi live gagal: ${fallbackReason}`,
            beforeState: { adapterMode: "LIVE", modelId: resolvedModelId },
            afterState: {
              adapterMode: "STUB",
              fallbackUsed: true,
              fallbackReason,
            },
          });
        });

        if (options.chatMode) {
          const chatFallback = await runDeterministicChatTurn({
            entityId,
            instruction,
            attachedDocuments: options.attachedDocuments ?? [],
            activePeriodId: options.activePeriodId,
            currentRoute: options.currentRoute,
            tools,
            rec,
            onTextDelta: options.onTextDelta,
          });
          planSteps = chatFallback.planSteps;
          summary = `[Fallback Deterministik] Inferensi live (${resolvedModelId}) tidak tersedia sehingga alur aman dijalankan secara deterministik.\n\n${chatFallback.summary}`;
        } else {
          const stubResult = await runDeterministicStubWorkflow({
            entityId,
            instruction,
            tools,
            rec,
          });
          planSteps = stubResult.planSteps;
          summary = `[Fallback Deterministik] Inferensi live (${resolvedModelId}) tidak tersedia sehingga alur aman dijalankan secara deterministik. ${stubResult.summary}`;
        }
      }
    }

    const pendingApprovalIds = [...rec.pendingApprovalIds];
    const finalStatus: AgentRunStatus =
      pendingApprovalIds.length > 0 ? "AWAITING_APPROVAL" : "COMPLETED";

    if (pendingApprovalIds.length > 0) {
      options.onEvent?.({
        type: "approval_pause",
        runId,
        pendingApprovalIds,
        message: `Eksekusi berhenti sementara: ${pendingApprovalIds.length} pengajuan menunggu tinjauan manusia di Gerbang Persetujuan.`,
      });
    }

    const updatedRes = await query<AgentRunRow>(
      `UPDATE agent_runs
       SET adapter_mode = $1,
           fallback_used = $2,
           fallback_reason = $3,
           status = $4,
           plan_steps = $5::jsonb,
           summary = $6,
           pending_approval_ids = $7::jsonb,
           completed_at = now()
       WHERE id = $8
       RETURNING *`,
      [
        finalAdapterMode,
        fallbackUsed,
        fallbackReason,
        finalStatus,
        JSON.stringify(planSteps),
        summary,
        JSON.stringify(pendingApprovalIds),
        runId,
      ],
    );

    const completedRun = mapRun(updatedRes.rows[0], rec.recordedCalls);
    logAgentEvent("agent.run.completed", {
      runId,
      entityId,
      status: finalStatus,
      adapterMode: finalAdapterMode,
      fallbackUsed,
      toolCallCount: rec.recordedCalls.length,
      pendingApprovalCount: pendingApprovalIds.length,
      durationMs: Math.max(0, Date.now() - runStartedAtMs),
    });
    options.onEvent?.({ type: "run_completed", run: completedRun });
    return completedRun;
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Eksekusi Agen Pembukuan gagal";
    logAgentEvent(
      "agent.run.failed",
      {
        runId,
        entityId,
        errorMessage,
        durationMs: Math.max(0, Date.now() - runStartedAtMs),
      },
      "error",
    );
    await query(
      `UPDATE agent_runs
       SET status = 'FAILED', error_message = $1, completed_at = now()
       WHERE id = $2`,
      [errorMessage, runId],
    );
    options.onEvent?.({ type: "run_error", runId, error: errorMessage });
    throw err;
  }
}
