import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import { DEMO_ENTITY_IDS, resetDemoData } from "@/db/seed";
import { listAuditLogs } from "@/services/audit";
import {
  listSourceDocuments,
  loadSyntheticSampleKit,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import { getEntityContext } from "@/services/entities";
import {
  listApprovalRequests,
  listJournalEntries,
} from "@/services/ledger";
import { getTaxSummary } from "@/services/tax";
import {
  AUTONOMOUS_TOOLS,
  HITL_GATED_TOOLS,
  listAgentRuns,
  runAgentOrchestrator,
} from "@/services/agent";
import type { AgentStreamEvent } from "@/types/domain";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Agen Pembukuan Unified Orchestrator & Code-Enforced HITL", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await resetDemoData();
  });

  afterAll(async () => {
    await closePool();
  });

  it("exposes all 10 autonomous tools and all 4 HITL-gated tools", () => {
    expect(AUTONOMOUS_TOOLS).toEqual([
      "extract_source_document",
      "list_chart_of_accounts",
      "check_duplicate_documents",
      "create_draft_journal",
      "parse_bank_statement",
      "reconcile_bank_mutations",
      "detect_ledger_anomalies",
      "generate_financial_statements",
      "calculate_preliminary_tax",
      "search_tax_regulation",
    ]);
    expect(HITL_GATED_TOOLS).toEqual([
      "request_post_journals",
      "request_correction_journal",
      "request_close_period",
      "request_finalize_tax_summary",
    ]);
  });

  it("returns live openAnomalyCount in getEntityContext after loading Sample Kit", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const before = await getEntityContext(entityId);
    expect(before).not.toBeNull();
    expect(before!.openAnomalyCount).toBe(0);
    expect(before!.cashBalance).toBe(46_250_000);
    expect(before!.pendingApprovalCount).toBe(0);

    await loadSyntheticSampleKit(entityId);

    const after = await getEntityContext(entityId);
    expect(after!.openAnomalyCount).toBeGreaterThan(0);
  });

  it("runs full multi-step workflow, streams events, persists agent_runs/agent_tool_calls/audit_logs, and pauses at Gerbang Persetujuan without mutating Buku Besar", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    await loadSyntheticSampleKit(entityId);

    // Also add one unextracted doc so extract_source_document executes in the flow
    const uploaded = await uploadAndExtractSourceDocument(entityId, {
      fileName: "nota-es-batu.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("TOKO ES BATU\nTanggal: 2026-12-18\nTotal: Rp 85.000"),
      documentType: "RECEIPT",
      createdBy: "Akuntan",
    });
    await query(
      `UPDATE source_documents SET status = 'UPLOADED', extracted_data = NULL WHERE id = $1`,
      [uploaded.id],
    );

    const postedBefore = await listJournalEntries(entityId, "POSTED");
    const events: AgentStreamEvent[] = [];

    const run = await runAgentOrchestrator(entityId, {
      triggerMode: "WORKFLOW",
      instruction:
        "Proses semua nota, cek duplikat, rekonsiliasi mutasi BCA, deteksi anomali, buat Draf Jurnal, siapkan laporan & pajak.",
      onEvent: (ev) => events.push(ev),
    });

    expect(run.triggerMode).toBe("WORKFLOW");
    expect(run.adapterMode).toBe("STUB");
    expect(run.status).toBe("AWAITING_APPROVAL");
    expect(run.planSteps.length).toBeGreaterThanOrEqual(4);
    expect(run.pendingApprovalIds.length).toBeGreaterThanOrEqual(1);

    const calledTools = new Set(run.toolCalls.map((t) => t.toolName));
    expect(calledTools.has("list_chart_of_accounts")).toBe(true);
    expect(calledTools.has("extract_source_document")).toBe(true);
    expect(calledTools.has("check_duplicate_documents")).toBe(true);
    expect(calledTools.has("parse_bank_statement")).toBe(true);
    expect(calledTools.has("reconcile_bank_mutations")).toBe(true);
    expect(calledTools.has("detect_ledger_anomalies")).toBe(true);
    expect(calledTools.has("create_draft_journal")).toBe(true);
    expect(calledTools.has("request_post_journals")).toBe(true);
    expect(calledTools.has("generate_financial_statements")).toBe(true);
    expect(calledTools.has("calculate_preliminary_tax")).toBe(true);
    expect(calledTools.has("search_tax_regulation")).toBe(true);

    // Every tool call succeeded and streamed start/result events
    expect(run.toolCalls.every((t) => t.status === "SUCCESS")).toBe(true);
    expect(events.some((e) => e.type === "run_started")).toBe(true);
    expect(events.some((e) => e.type === "plan")).toBe(true);
    expect(events.some((e) => e.type === "tool_call_start")).toBe(true);
    expect(events.some((e) => e.type === "tool_call_result")).toBe(true);
    expect(events.some((e) => e.type === "approval_pause")).toBe(true);
    expect(events.some((e) => e.type === "run_completed")).toBe(true);

    // Persisted in agent_runs & agent_tool_calls
    const persistedRuns = await listAgentRuns(entityId);
    expect(persistedRuns.length).toBe(1);
    expect(persistedRuns[0].id).toBe(run.id);
    expect(persistedRuns[0].toolCalls.length).toBe(run.toolCalls.length);

    // Persisted in Jejak Audit (audit_logs)
    const auditLogs = await listAuditLogs(entityId, 200);
    const agentToolAudits = auditLogs.filter(
      (a) => a.action === "AGENT_TOOL_CALL" && a.actor === "Agen Pembukuan",
    );
    expect(agentToolAudits.length).toBe(run.toolCalls.length);

    // CRITICAL INVARIANT: Buku Besar POSTED journals did NOT change
    const postedAfter = await listJournalEntries(entityId, "POSTED");
    expect(postedAfter.length).toBe(postedBefore.length);

    // Approvals created are strictly PENDING
    const { requests: pendingApprovals } = await listApprovalRequests(
      entityId,
      "PENDING",
    );
    expect(pendingApprovals.length).toBeGreaterThanOrEqual(1);
    expect(pendingApprovals.every((a) => a.requestType === "POST_JOURNAL")).toBe(true);

    // Dashboard context reflects live pending approvals & open anomalies
    const ctxAfter = await getEntityContext(entityId);
    expect(ctxAfter!.pendingApprovalCount).toBe(pendingApprovals.length);
    expect(ctxAfter!.openAnomalyCount).toBeGreaterThan(0);
  });

  it("enforces HITL gate on request_correction_journal, request_close_period, and request_finalize_tax_summary via Command Bar without direct mutation", async () => {
    const entityId = DEMO_ENTITY_IDS.PKP;
    const ctxBefore = await getEntityContext(entityId);
    const activePeriod = ctxBefore!.periods[0];
    const postedBefore = await listJournalEntries(entityId, "POSTED");

    // 1. Correction Journal command
    const corrRun = await runAgentOrchestrator(entityId, {
      triggerMode: "COMMAND_BAR",
      instruction: "Ajukan jurnal koreksi untuk jurnal terakhir karena salah klasifikasi akun beban.",
    });
    expect(corrRun.triggerMode).toBe("COMMAND_BAR");
    expect(corrRun.status).toBe("AWAITING_APPROVAL");
    expect(
      corrRun.toolCalls.some(
        (t) =>
          t.toolName === "request_correction_journal" &&
          t.toolCategory === "HITL_GATED" &&
          t.status === "SUCCESS",
      ),
    ).toBe(true);

    const postedAfterCorr = await listJournalEntries(entityId, "POSTED");
    expect(postedAfterCorr.length).toBe(postedBefore.length);
    const { requests: corrApprovals } = await listApprovalRequests(
      entityId,
      "PENDING",
    );
    expect(corrApprovals.some((a) => a.requestType === "CORRECTION_JOURNAL")).toBe(true);

    // 2. Finalize Tax Summary command
    const taxRun = await runAgentOrchestrator(entityId, {
      triggerMode: "COMMAND_BAR",
      instruction: "Hitung PPN masa Desember 2026 dan ajukan finalisasi ringkasan pajak.",
    });
    expect(taxRun.status).toBe("AWAITING_APPROVAL");
    expect(
      taxRun.toolCalls.some(
        (t) =>
          t.toolName === "request_finalize_tax_summary" &&
          t.toolCategory === "HITL_GATED" &&
          t.status === "SUCCESS",
      ),
    ).toBe(true);

    const taxSummary = await getTaxSummary(entityId, activePeriod.id);
    expect(taxSummary).not.toBeNull();
    expect(taxSummary!.status).toBe("PENDING_APPROVAL");
    expect(taxSummary!.status).not.toBe("FINALIZED");

    // 3. Close Period command
    const closeRun = await runAgentOrchestrator(entityId, {
      triggerMode: "COMMAND_BAR",
      instruction: "Siapkan laporan keuangan dan ajukan tutup buku Desember 2026.",
    });
    expect(closeRun.status).toBe("AWAITING_APPROVAL");
    expect(
      closeRun.toolCalls.some(
        (t) =>
          t.toolName === "request_close_period" &&
          t.toolCategory === "HITL_GATED" &&
          t.status === "SUCCESS",
      ),
    ).toBe(true);

    const ctxAfterClose = await getEntityContext(entityId);
    expect(ctxAfterClose!.periods[0].status).toBe("TERBUKA");
    const { requests: allPending } = await listApprovalRequests(
      entityId,
      "PENDING",
    );
    expect(allPending.some((a) => a.requestType === "CLOSE_PERIOD")).toBe(true);
    expect(allPending.some((a) => a.requestType === "FINALIZE_TAX_SUMMARY")).toBe(true);
  });

  it("cascades resetDemoData cleanly across agent_runs and agent_tool_calls", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    await runAgentOrchestrator(entityId, {
      triggerMode: "COMMAND_BAR",
      instruction: "Cek pajak PPh Final 0,5% PP 55/2022.",
    });

    const beforeRuns = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM agent_runs`,
    );
    const beforeCalls = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM agent_tool_calls`,
    );
    expect(Number(beforeRuns.rows[0].count)).toBeGreaterThan(0);
    expect(Number(beforeCalls.rows[0].count)).toBeGreaterThan(0);

    await resetDemoData();

    const afterRuns = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM agent_runs`,
    );
    const afterCalls = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM agent_tool_calls`,
    );
    expect(Number(afterRuns.rows[0].count)).toBe(0);
    expect(Number(afterCalls.rows[0].count)).toBe(0);
  });

  it("parses an existing UPLOADED BANK_STATEMENT in place without duplicating source_documents", async () => {
    const entityId = DEMO_ENTITY_IDS.NON_PKP;
    const csv = [
      "Tanggal,Keterangan,Debit,Kredit,Saldo",
      "05/12/2026,TRANSFER PEMASOK,150000,0,10000000",
    ].join("\n");
    const uploaded = await uploadAndExtractSourceDocument(entityId, {
      fileName: "mutasi-bca-inplace.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
      documentType: "BANK_STATEMENT",
    });
    expect(uploaded.status).toBe("UPLOADED");

    const beforeDocs = await listSourceDocuments(entityId);
    expect(beforeDocs.length).toBe(1);

    await runAgentOrchestrator(entityId, {
      triggerMode: "WORKFLOW",
      instruction: "Proses mutasi bank yang sudah diunggah",
    });

    const afterDocs = await listSourceDocuments(entityId);
    expect(afterDocs.length).toBe(1);
    expect(afterDocs[0].id).toBe(uploaded.id);
    expect(afterDocs[0].status).toBe("PARSED");
  });
});
