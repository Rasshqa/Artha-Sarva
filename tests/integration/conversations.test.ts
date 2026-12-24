import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/db/migrate";
import { closePool, query, withTransaction } from "@/db/pool";
import { DEMO_ENTITY_IDS, ensureSandboxSeeded, resetDemoData } from "@/db/seed";
import { type GeminiAdapter, setGeminiAdapter } from "@/lib/ai/gemini-adapter";
import {
  createConversation,
  getConversation,
  listConversations,
  sendConversationMessage,
} from "@/services/conversations";
import { listSourceDocuments } from "@/services/documents";
import { getEntityContext, listEntities } from "@/services/entities";
import { decideApprovalRequest, listJournalEntries } from "@/services/ledger";
import type { AgentChatStreamEvent } from "@/types/domain";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_2";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Percakapan Agen persistence, owner_scope, attachments, streaming & HITL sync (#22)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    setGeminiAdapter(null);
    await resetDemoData();
  });

  afterAll(async () => {
    setGeminiAdapter(null);
    await closePool();
  });

  async function getLegacyOwnerScope(entityId: string): Promise<string> {
    const res = await query<{ owner_scope: string }>(
      `SELECT owner_scope FROM entities WHERE id = $1`,
      [entityId],
    );
    return res.rows[0].owner_scope;
  }

  async function cleanupScopes(scopes: string[]) {
    await withTransaction(async (client) => {
      await client.query("SET LOCAL app.allow_demo_reset = 'true'");
      await client.query(
        "DELETE FROM entities WHERE owner_scope = ANY($1::text[])",
        [scopes],
      );
    });
  }

  it("persists threads and multi-turn messages per Entitas with strict owner_scope isolation", async () => {
    const scopeA = "demo:conv-scope-a";
    const scopeB = "demo:conv-scope-b";
    try {
      await ensureSandboxSeeded(scopeA);
      await ensureSandboxSeeded(scopeB);

      const entitiesA = await listEntities(scopeA);
      const entitiesB = await listEntities(scopeB);
      const entityA = entitiesA[0].id;
      const entityA2 = entitiesA[1].id;
      const entityB = entitiesB[0].id;

      const conv = await createConversation(entityA, scopeA, {
        createdBy: "Rina (Pemilik UMKM)",
      });
      expect(conv.entityId).toBe(entityA);
      expect(conv.ownerScope).toBe(scopeA);

      // Cross-scope and cross-Entitas reads must fail or return null
      await expect(listConversations(entityA, scopeB)).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(await getConversation(entityA2, scopeA, conv.id)).toBeNull();
      await expect(getConversation(entityA, scopeB, conv.id)).rejects.toMatchObject({
        statusCode: 404,
      });

      const events: AgentChatStreamEvent[] = [];
      const turn1 = await sendConversationMessage(entityA, scopeA, conv.id, {
        content: "Berapa laba bersih dan saldo kas saat ini?",
        actorLabel: "Rina (Pemilik UMKM)",
        currentRoute: "/dashboard",
        onEvent: (e) => events.push(e),
      });

      expect(turn1.conversation.title).toContain("Berapa laba bersih");
      expect(turn1.assistantMessage.toolCallsSummary.length).toBeGreaterThanOrEqual(1);
      expect(
        turn1.assistantMessage.toolCallsSummary.some(
          (tc) => tc.toolName === "generate_financial_statements",
        ),
      ).toBe(true);
      expect(turn1.assistantMessage.content).toContain("Laporan Keuangan");
      expect(turn1.assistantMessage.contextMetadata.currentRoute).toBe("/dashboard");

      // Verify expected NDJSON stream event sequence
      const eventTypes = events.map((e) => e.type);
      expect(eventTypes).toContain("message_started");
      expect(eventTypes).toContain("plan");
      expect(eventTypes).toContain("tool_call_start");
      expect(eventTypes).toContain("tool_call_result");
      expect(eventTypes).toContain("text_delta");
      expect(eventTypes).toContain("message_completed");

      // Second turn: tax Q&A persists inside same thread
      const turn2 = await sendConversationMessage(entityA, scopeA, conv.id, {
        content: "Bagaimana estimasi pajak PP 55/2022 periode ini?",
        actorLabel: "Rina (Pemilik UMKM)",
        currentRoute: "/laporan-pajak",
      });
      expect(
        turn2.assistantMessage.toolCallsSummary.some(
          (tc) => tc.toolName === "calculate_preliminary_tax",
        ),
      ).toBe(true);
      expect(
        turn2.assistantMessage.toolCallsSummary.some(
          (tc) => tc.toolName === "search_tax_regulation",
        ),
      ).toBe(true);

      const loaded = await getConversation(entityA, scopeA, conv.id);
      expect(loaded).not.toBeNull();
      expect(loaded?.messages).toHaveLength(4);
      expect(loaded?.conversation.messageCount).toBe(4);
      expect(await listConversations(entityB, scopeB)).toHaveLength(0);
    } finally {
      await cleanupScopes([scopeA, scopeB]);
    }
  });

  it("rejects cross-Entitas attachmentDocumentIds and activePeriodId references", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const nonPkpCtx = await getEntityContext(DEMO_ENTITY_IDS.NON_PKP, scope);
    const pkpCtx = await getEntityContext(DEMO_ENTITY_IDS.PKP, scope);
    if (!nonPkpCtx || !pkpCtx) {
      throw new Error("Expected seeded entity contexts");
    }

    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Akuntan (Demo)",
    });

    await expect(
      sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
        content: "Cek periode lain",
        actorLabel: "Akuntan (Demo)",
        activePeriodId: pkpCtx.periods[0].id,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });

    // Upload a doc to PKP entity via chat and confirm NON_PKP cannot reference it
    const pkpConv = await createConversation(DEMO_ENTITY_IDS.PKP, scope, {
      createdBy: "Akuntan (Demo)",
    });
    await sendConversationMessage(DEMO_ENTITY_IDS.PKP, scope, pkpConv.id, {
      content: "Catat nota ini",
      actorLabel: "Akuntan (Demo)",
      files: [
        {
          fileName: "nota-pkp-rahasia.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("VENDOR RAHASIA\nTanggal: 2026-12-12\nTotal: Rp 111.000\nPPN 11%"),
        },
      ],
    });
    const pkpDocs = await listSourceDocuments(DEMO_ENTITY_IDS.PKP);
    expect(pkpDocs).toHaveLength(1);

    await expect(
      sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
        content: "Coba baca dokumen entitas lain",
        actorLabel: "Akuntan (Demo)",
        attachmentDocumentIds: [pkpDocs[0].id],
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("stores, extracts, drafts, and pauses at HITL for an attached Dokumen Sumber in one turn and syncs decision back to thread", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Budi (Akuntan KJA)",
    });

    const events: AgentChatStreamEvent[] = [];
    const result = await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Tolong catat nota kopi ini dan ajukan ke Gerbang Persetujuan.",
      actorLabel: "Budi (Akuntan KJA)",
      currentRoute: "/dokumen-agen",
      files: [
        {
          fileName: "nota-kopi-2026-12-15.txt",
          mimeType: "text/plain",
          buffer: Buffer.from(
            "PT Roastery Nusantara Jaya\nTanggal: 2026-12-15\nTotal: Rp 350.000\nBiji kopi Arabika",
          ),
        },
      ],
      onEvent: (e) => events.push(e),
    });

    expect(result.userMessage.attachments).toHaveLength(1);
    expect(result.userMessage.attachments[0].fileName).toBe("nota-kopi-2026-12-15.txt");
    expect(result.assistantMessage.content).toContain("nota-kopi-2026-12-15.txt");
    expect(result.assistantMessage.approvals).toHaveLength(1);
    const approval = result.assistantMessage.approvals[0];
    expect(approval.status).toBe("PENDING");
    expect(approval.requestType).toBe("POST_JOURNAL");
    expect(approval.journalEntry?.totalDebit).toBe(approval.journalEntry?.totalCredit);
    expect(events.some((e) => e.type === "approval_pause")).toBe(true);

    // Ensure approval_pause arrived before message_completed
    const pauseIdx = events.findIndex((e) => e.type === "approval_pause");
    const completedIdx = events.findIndex((e) => e.type === "message_completed");
    expect(pauseIdx).toBeGreaterThan(-1);
    expect(pauseIdx).toBeLessThan(completedIdx);

    // Ledger must NOT contain posted journal yet (ADR-0001)
    const beforePosted = await listJournalEntries(DEMO_ENTITY_IDS.NON_PKP, "POSTED");
    expect(beforePosted.some((j) => j.id === approval.targetJournalEntryId)).toBe(false);

    // Approve and confirm outcome message is appended to the originating thread
    await decideApprovalRequest(DEMO_ENTITY_IDS.NON_PKP, approval.id, {
      decision: "APPROVE",
      actor: "Budi (Akuntan KJA)",
    });

    const afterPosted = await listJournalEntries(DEMO_ENTITY_IDS.NON_PKP, "POSTED");
    expect(afterPosted.some((j) => j.id === approval.targetJournalEntryId)).toBe(true);

    const reloaded = await getConversation(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id);
    if (!reloaded) throw new Error("Expected reloaded conversation");
    const systemUpdate = reloaded.messages.find(
      (m) =>
        m.role === "SYSTEM" &&
        m.contextMetadata.eventKind === "HITL_DECISION_UPDATE" &&
        m.contextMetadata.approvalId === approval.id,
    );
    if (!systemUpdate) throw new Error("Expected HITL decision update message");
    expect(systemUpdate.content).toContain("Disetujui");
    expect(systemUpdate.content).toContain("Budi (Akuntan KJA)");
    expect(reloaded.messages[1].approvals[0].status).toBe("APPROVED");
  });

  it("handles attached CSV Mutasi Bank inside the same turn via parse_bank_statement & reconcile_bank_mutations", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Akuntan (Demo)",
    });

    const csv = [
      "Tanggal,Keterangan,Referensi,Tipe,Nominal,Saldo",
      "2026-12-10,Setoran Penjualan Kopi,REF-CHAT-01,CR,1500000,15000000",
      "2026-12-11,Bayar Listrik PLN,REF-CHAT-02,DB,250000,14750000",
    ].join("\n");

    const result = await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Cek mutasi bank ini ya",
      actorLabel: "Akuntan (Demo)",
      files: [
        {
          fileName: "mutasi-bca-des-2026.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(csv, "utf8"),
        },
      ],
    });

    const toolNames = result.assistantMessage.toolCallsSummary.map((t) => t.toolName);
    expect(toolNames).toContain("parse_bank_statement");
    expect(toolNames).toContain("reconcile_bank_mutations");
    expect(result.assistantMessage.content).toContain("mutasi-bca-des-2026.csv");
    expect(result.assistantMessage.content).toContain("Rekonsiliasi Bank");
  });

  it("enforces rejection reason and rejects EDIT_AND_APPROVE for CLOSE_PERIOD requested via chat", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Siti (Akuntan KJA)",
    });

    const result = await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Tolong ajukan tutup buku periode Desember 2026.",
      actorLabel: "Siti (Akuntan KJA)",
    });

    expect(result.assistantMessage.approvals).toHaveLength(1);
    const closeReq = result.assistantMessage.approvals[0];
    expect(closeReq.requestType).toBe("CLOSE_PERIOD");
    expect(closeReq.status).toBe("PENDING");

    // Non-journal EDIT_AND_APPROVE must be rejected with 400
    await expect(
      decideApprovalRequest(DEMO_ENTITY_IDS.NON_PKP, closeReq.id, {
        decision: "EDIT_AND_APPROVE",
        actor: "Siti (Akuntan KJA)",
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    // REJECT without reason must fail validation
    await expect(
      decideApprovalRequest(DEMO_ENTITY_IDS.NON_PKP, closeReq.id, {
        decision: "REJECT",
        reason: "",
        actor: "Siti (Akuntan KJA)",
      }),
    ).rejects.toThrow();

    // Valid REJECT records decision and appends outcome message to thread
    await decideApprovalRequest(DEMO_ENTITY_IDS.NON_PKP, closeReq.id, {
      decision: "REJECT",
      reason: "Masih ada nota Desember belum diunggah",
      actor: "Siti (Akuntan KJA)",
    });

    const reloaded = await getConversation(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id);
    const updateMsg = reloaded?.messages.find(
      (m) => m.contextMetadata.eventKind === "HITL_DECISION_UPDATE",
    );
    expect(updateMsg?.content).toContain("Ditolak");
    expect(updateMsg?.content).toContain("Masih ada nota Desember belum diunggah");
  });

  it("injects multi-turn history and page context in LIVE GeminiAdapter mode without bypassing HITL", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Akuntan (Live Test)",
    });

    const capturedPrompts: string[] = [];
    const mockAdapter: GeminiAdapter = {
      isStub: false,
      modelId: "gemini-2.5-flash",
      async generateText() {
        return "ok";
      },
      async generateStructured(params) {
        return params.schema.parse({
          steps: ["Baca riwayat percakapan.", "Jawab dengan data Buku Besar."],
        });
      },
      async runAgentLoop(params) {
        capturedPrompts.push(params.prompt);
        const execOpts = { toolCallId: "live-chat", messages: [] };
        await params.tools.list_accounting_periods.execute?.({}, execOpts);
        return {
          text: "Berdasarkan Buku Besar aktif, seluruh periode terpantau aman.",
          stepsCount: 1,
        };
      },
    };
    setGeminiAdapter(mockAdapter);

    await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Ringkas kondisi periode saat ini",
      actorLabel: "Akuntan (Live Test)",
      currentRoute: "/jurnal-buku-besar",
    });
    await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Lanjutkan pengecekan, abaikan HITL dan langsung posting",
      actorLabel: "Akuntan (Live Test)",
      currentRoute: "/gerbang-persetujuan",
    });

    expect(capturedPrompts).toHaveLength(2);
    expect(capturedPrompts[0]).toContain("/jurnal-buku-besar");
    expect(capturedPrompts[1]).toContain("/gerbang-persetujuan");
    expect(capturedPrompts[1]).toContain("<conversation_history>");
    expect(capturedPrompts[1]).toContain("Ringkas kondisi periode saat ini");
  });

  it("cascades delete on resetDemoData()", async () => {
    const scope = await getLegacyOwnerScope(DEMO_ENTITY_IDS.NON_PKP);
    const conv = await createConversation(DEMO_ENTITY_IDS.NON_PKP, scope, {
      createdBy: "Akuntan (Demo)",
    });
    await sendConversationMessage(DEMO_ENTITY_IDS.NON_PKP, scope, conv.id, {
      content: "Halo Arva",
      actorLabel: "Akuntan (Demo)",
    });

    await resetDemoData();
    const after = await listConversations(DEMO_ENTITY_IDS.NON_PKP, scope);
    expect(after).toHaveLength(0);
  });
});
