import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query, withTransaction } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { runAgentOrchestrator } from "@/services/agent";
import {
  getSourceDocument,
  listSourceDocuments,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import { getEntityContext } from "@/services/entities";
import { LedgerError, getApprovalRequest } from "@/services/ledger";
import type {
  AgentChatAttachment,
  AgentChatContextMetadata,
  AgentChatStreamEvent,
  AgentChatToolSummary,
  AgentConversationDetail,
  AgentConversationMessage,
  AgentConversationRole,
  AgentConversationSummary,
  AgentRun,
  ApprovalRequest,
  SourceDocument,
  SourceDocumentType,
} from "@/types/domain";

const DEFAULT_CONVERSATION_TITLE = "Percakapan Baru";
const MAX_HISTORY_MESSAGES = 8;

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
});

export const sendConversationMessageSchema = z.object({
  content: z.string().trim().max(2000).optional().default(""),
  currentRoute: z.string().trim().max(160).nullable().optional(),
  activePeriodId: z.string().uuid().nullable().optional(),
  attachmentDocumentIds: z.array(z.string().uuid()).max(5).optional().default([]),
  stream: z.boolean().optional().default(true),
});

interface ConversationRow {
  id: string;
  entity_id: string;
  owner_scope: string;
  title: string;
  created_by: string;
  last_message_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
  message_count?: string | number;
  last_message_preview?: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  entity_id: string;
  owner_scope: string;
  role: AgentConversationRole;
  content: string;
  agent_run_id: string | null;
  attachment_document_ids: unknown;
  tool_calls_summary: unknown;
  approval_request_ids: unknown;
  context_metadata: unknown;
  created_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function parseUuidArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.length > 0);
}

function parseToolSummaries(raw: unknown): AgentChatToolSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw as AgentChatToolSummary[];
}

function parseContextMetadata(raw: unknown): AgentChatContextMetadata {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as AgentChatContextMetadata;
}

function mapAttachment(doc: SourceDocument): AgentChatAttachment {
  return {
    id: doc.id,
    fileName: doc.fileName,
    documentType: doc.documentType,
    mimeType: doc.mimeType,
    fileSizeBytes: doc.fileSizeBytes,
    status: doc.status,
    confidenceScore: doc.confidenceScore,
    extractedVendor: doc.extractedData?.vendor ?? null,
    extractedTotalAmount: doc.extractedData?.totalAmount ?? null,
    extractedDate: doc.extractedData?.documentDate ?? null,
  };
}

function mapConversationSummary(row: ConversationRow): AgentConversationSummary {
  return {
    id: row.id,
    entityId: row.entity_id,
    ownerScope: row.owner_scope,
    title: row.title,
    createdBy: row.created_by,
    lastMessageAt: toIso(row.last_message_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    messageCount: Number(row.message_count ?? 0),
    lastMessagePreview: (row.last_message_preview ?? "").slice(0, 140),
  };
}

function buildConversationTitle(content: string, files: Array<{ fileName: string }>): string {
  const cleaned = content.replace(/\s+/g, " ").trim();
  if (cleaned) {
    return cleaned.length > 64 ? `${cleaned.slice(0, 61)}...` : cleaned;
  }
  if (files[0]) {
    return `Lampiran: ${files[0].fileName}`.slice(0, 64);
  }
  return DEFAULT_CONVERSATION_TITLE;
}

async function assertEntityOwnedByScope(
  entityId: string,
  ownerScope: string,
): Promise<void> {
  const res = await query<{ owner_scope: string }>(
    `SELECT owner_scope FROM entities WHERE id = $1 LIMIT 1`,
    [entityId],
  );
  const row = res.rows[0];
  if (!row || row.owner_scope !== ownerScope) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }
}

async function hydrateMessages(
  entityId: string,
  rows: MessageRow[],
): Promise<AgentConversationMessage[]> {
  if (rows.length === 0) return [];

  const docIdSet = new Set<string>();
  const approvalIdSet = new Set<string>();
  for (const row of rows) {
    for (const id of parseUuidArray(row.attachment_document_ids)) docIdSet.add(id);
    for (const id of parseUuidArray(row.approval_request_ids)) approvalIdSet.add(id);
  }

  const docsById = new Map<string, AgentChatAttachment>();
  if (docIdSet.size > 0) {
    const allDocs = await listSourceDocuments(entityId);
    for (const doc of allDocs) {
      if (docIdSet.has(doc.id)) {
        docsById.set(doc.id, mapAttachment(doc));
      }
    }
  }

  const approvalsById = new Map<string, ApprovalRequest>();
  if (approvalIdSet.size > 0) {
    const results = await Promise.all(
      [...approvalIdSet].map((id) => getApprovalRequest(entityId, id)),
    );
    for (const approval of results) {
      if (approval) {
        approvalsById.set(approval.id, approval);
      }
    }
  }

  return rows.map((row) => {
    const attachmentDocumentIds = parseUuidArray(row.attachment_document_ids);
    const approvalRequestIds = parseUuidArray(row.approval_request_ids);
    return {
      id: row.id,
      conversationId: row.conversation_id,
      entityId: row.entity_id,
      role: row.role,
      content: row.content,
      agentRunId: row.agent_run_id,
      attachmentDocumentIds,
      attachments: attachmentDocumentIds
        .map((id) => docsById.get(id))
        .filter((item): item is AgentChatAttachment => Boolean(item)),
      toolCallsSummary: parseToolSummaries(row.tool_calls_summary),
      approvalRequestIds,
      approvals: approvalRequestIds
        .map((id) => approvalsById.get(id))
        .filter((item): item is ApprovalRequest => Boolean(item)),
      contextMetadata: parseContextMetadata(row.context_metadata),
      createdAt: toIso(row.created_at),
    };
  });
}

async function getConversationSummaryRow(
  entityId: string,
  ownerScope: string,
  conversationId: string,
): Promise<ConversationRow | null> {
  const res = await query<ConversationRow>(
    `SELECT c.*,
            COALESCE(stats.msg_count, 0) AS message_count,
            COALESCE(last_msg.content, '') AS last_message_preview
     FROM agent_conversations c
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS msg_count
       FROM agent_messages m
       WHERE m.conversation_id = c.id
     ) stats ON TRUE
     LEFT JOIN LATERAL (
       SELECT m.content
       FROM agent_messages m
       WHERE m.conversation_id = c.id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 1
     ) last_msg ON TRUE
     WHERE c.id = $1 AND c.entity_id = $2 AND c.owner_scope = $3
     LIMIT 1`,
    [conversationId, entityId, ownerScope],
  );
  return res.rows[0] ?? null;
}

export async function listConversations(
  entityId: string,
  ownerScope: string,
  limit = 30,
): Promise<AgentConversationSummary[]> {
  await ensureDemoSeeded();
  await assertEntityOwnedByScope(entityId, ownerScope);
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
  const res = await query<ConversationRow>(
    `SELECT c.*,
            COALESCE(stats.msg_count, 0) AS message_count,
            COALESCE(last_msg.content, '') AS last_message_preview
     FROM agent_conversations c
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS msg_count
       FROM agent_messages m
       WHERE m.conversation_id = c.id
     ) stats ON TRUE
     LEFT JOIN LATERAL (
       SELECT m.content
       FROM agent_messages m
       WHERE m.conversation_id = c.id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 1
     ) last_msg ON TRUE
     WHERE c.entity_id = $1 AND c.owner_scope = $2
     ORDER BY c.last_message_at DESC, c.id DESC
     LIMIT $3`,
    [entityId, ownerScope, safeLimit],
  );
  return res.rows.map(mapConversationSummary);
}

export async function createConversation(
  entityId: string,
  ownerScope: string,
  input: { title?: string; createdBy: string },
): Promise<AgentConversationSummary> {
  await ensureDemoSeeded();
  await assertEntityOwnedByScope(entityId, ownerScope);
  const title = input.title?.trim() || DEFAULT_CONVERSATION_TITLE;
  const res = await query<ConversationRow>(
    `INSERT INTO agent_conversations (entity_id, owner_scope, title, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING *, 0 AS message_count, '' AS last_message_preview`,
    [entityId, ownerScope, title, input.createdBy.trim() || "Pengguna"],
  );
  return mapConversationSummary(res.rows[0]);
}

export async function getConversation(
  entityId: string,
  ownerScope: string,
  conversationId: string,
): Promise<AgentConversationDetail | null> {
  await ensureDemoSeeded();
  await assertEntityOwnedByScope(entityId, ownerScope);
  const convRow = await getConversationSummaryRow(entityId, ownerScope, conversationId);
  if (!convRow) return null;

  const msgRes = await query<MessageRow>(
    `SELECT * FROM agent_messages
     WHERE conversation_id = $1 AND entity_id = $2 AND owner_scope = $3
     ORDER BY created_at ASC, id ASC`,
    [conversationId, entityId, ownerScope],
  );
  const messages = await hydrateMessages(entityId, msgRes.rows);
  return {
    conversation: mapConversationSummary(convRow),
    messages,
  };
}

export interface UploadedChatFile {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  documentType?: SourceDocumentType;
}

export interface SendConversationMessageInput {
  content: string;
  actorLabel: string;
  currentRoute?: string | null;
  activePeriodId?: string | null;
  attachmentDocumentIds?: string[];
  files?: UploadedChatFile[];
  onEvent?: (event: AgentChatStreamEvent) => void;
}

export interface SendConversationMessageResult {
  conversation: AgentConversationSummary;
  userMessage: AgentConversationMessage;
  assistantMessage: AgentConversationMessage;
  run: AgentRun;
}

export async function sendConversationMessage(
  entityId: string,
  ownerScope: string,
  conversationId: string,
  input: SendConversationMessageInput,
): Promise<SendConversationMessageResult> {
  await ensureDemoSeeded();
  await assertEntityOwnedByScope(entityId, ownerScope);

  const convRow = await getConversationSummaryRow(entityId, ownerScope, conversationId);
  if (!convRow) {
    throw new LedgerError("Percakapan Agen tidak ditemukan", 404);
  }

  const trimmedContent = input.content.trim();
  const files = input.files ?? [];
  const referencedDocIds = input.attachmentDocumentIds ?? [];
  if (!trimmedContent && files.length === 0 && referencedDocIds.length === 0) {
    throw new LedgerError("Pesan atau lampiran Dokumen Sumber wajib diisi", 400);
  }

  const ctx = await getEntityContext(entityId, ownerScope);
  if (!ctx) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }

  let resolvedPeriodLabel: string | null = null;
  if (input.activePeriodId) {
    const period = ctx.periods.find((p) => p.id === input.activePeriodId);
    if (!period) {
      throw new LedgerError("Periode Akuntansi tidak ditemukan untuk Entitas ini", 404);
    }
    resolvedPeriodLabel = period.label;
  } else if (ctx.periods[0]) {
    resolvedPeriodLabel = ctx.periods[0].label;
  }

  // Validate referenced existing documents belong to this entity
  const attachedDocs: SourceDocument[] = [];
  for (const docId of referencedDocIds) {
    const existing = await getSourceDocument(entityId, docId);
    if (!existing) {
      throw new LedgerError("Dokumen Sumber tidak ditemukan untuk Entitas ini", 404);
    }
    attachedDocs.push(existing);
  }

  // Store & extract newly uploaded files inside this same turn
  for (const file of files) {
    const stored = await uploadAndExtractSourceDocument(entityId, {
      fileName: file.fileName,
      mimeType: file.mimeType,
      buffer: file.buffer,
      documentType: file.documentType,
      createdBy: input.actorLabel,
    });
    attachedDocs.push(stored);
  }

  const allAttachmentIds = [...new Set(attachedDocs.map((d) => d.id))];

  // Load recent history before inserting current message
  const historyRes = await query<MessageRow>(
    `SELECT * FROM (
       SELECT * FROM agent_messages
       WHERE conversation_id = $1 AND entity_id = $2 AND owner_scope = $3
       ORDER BY created_at DESC, id DESC
       LIMIT $4
     ) recent
     ORDER BY created_at ASC, id ASC`,
    [conversationId, entityId, ownerScope, MAX_HISTORY_MESSAGES],
  );
  const historyPrompt = historyRes.rows
    .map((m) => `${m.role}: ${m.content.slice(0, 600)}`)
    .join("\n");

  const effectiveContent =
    trimmedContent ||
    `Tolong proses ${attachedDocs.map((d) => d.fileName).join(", ")} yang saya lampirkan.`;
  const nextTitle =
    convRow.title === DEFAULT_CONVERSATION_TITLE && Number(convRow.message_count ?? 0) === 0
      ? buildConversationTitle(trimmedContent, files)
      : convRow.title;

  const userMetadata: AgentChatContextMetadata = {
    currentRoute: input.currentRoute ?? null,
    activePeriodId: input.activePeriodId ?? ctx.periods[0]?.id ?? null,
    activePeriodLabel: resolvedPeriodLabel,
    eventKind: "CHAT",
  };

  const userMsgRow = await withTransaction(async (client) => {
    const inserted = await client.query<MessageRow>(
      `INSERT INTO agent_messages (
         conversation_id, entity_id, owner_scope, role, content,
         attachment_document_ids, context_metadata
       )
       VALUES ($1, $2, $3, 'USER', $4, $5::jsonb, $6::jsonb)
       RETURNING *`,
      [
        conversationId,
        entityId,
        ownerScope,
        effectiveContent,
        JSON.stringify(allAttachmentIds),
        JSON.stringify(userMetadata),
      ],
    );
    await client.query(
      `UPDATE agent_conversations
       SET title = $1, last_message_at = now(), updated_at = now()
       WHERE id = $2 AND entity_id = $3 AND owner_scope = $4`,
      [nextTitle, conversationId, entityId, ownerScope],
    );
    return inserted.rows[0];
  });

  const [hydratedUserMessage] = await hydrateMessages(entityId, [userMsgRow]);
  const assistantMessageId = randomUUID();
  let runIdRef = "";
  let pausedApprovalIds: string[] = [];
  let pausedApprovalMessage = "";

  const run = await runAgentOrchestrator(entityId, {
    triggerMode: "COMMAND_BAR",
    instruction: effectiveContent,
    actor: input.actorLabel,
    chatMode: true,
    conversationHistoryPrompt: historyPrompt,
    attachedDocuments: attachedDocs,
    currentRoute: input.currentRoute ?? null,
    activePeriodId: input.activePeriodId ?? ctx.periods[0]?.id ?? null,
    onTextDelta: (delta) => {
      input.onEvent?.({
        type: "text_delta",
        conversationId,
        messageId: assistantMessageId,
        delta,
      });
    },
    onEvent: (event) => {
      if (event.type === "run_started") {
        runIdRef = event.runId;
        input.onEvent?.({
          type: "message_started",
          conversationId,
          conversationTitle: nextTitle,
          userMessage: hydratedUserMessage,
          assistantMessageId,
          runId: event.runId,
          adapterMode: event.adapterMode,
          modelId: event.modelId,
        });
      } else if (event.type === "fallback_activated") {
        input.onEvent?.({
          type: "fallback_activated",
          conversationId,
          runId: event.runId,
          adapterMode: "STUB",
          reason: event.reason,
        });
      } else if (event.type === "plan") {
        input.onEvent?.({
          type: "plan",
          conversationId,
          runId: event.runId,
          steps: event.steps,
        });
      } else if (event.type === "tool_call_start") {
        input.onEvent?.({
          type: "tool_call_start",
          conversationId,
          runId: event.runId,
          stepIndex: event.stepIndex,
          toolName: event.toolName,
          toolCategory: event.toolCategory,
          args: event.args,
        });
      } else if (event.type === "tool_call_result") {
        input.onEvent?.({
          type: "tool_call_result",
          conversationId,
          runId: event.runId,
          toolCall: event.toolCall,
        });
      } else if (event.type === "approval_pause") {
        pausedApprovalIds = event.pendingApprovalIds;
        pausedApprovalMessage = event.message;
      } else if (event.type === "run_error") {
        input.onEvent?.({
          type: "error",
          conversationId,
          runId: event.runId || runIdRef,
          error: event.error,
        });
      }
    },
  });

  if (pausedApprovalIds.length > 0 || run.pendingApprovalIds.length > 0) {
    const approvalIdsToEmit =
      pausedApprovalIds.length > 0 ? pausedApprovalIds : run.pendingApprovalIds;
    const approvals = (
      await Promise.all(
        approvalIdsToEmit.map((id) => getApprovalRequest(entityId, id)),
      )
    ).filter((item): item is ApprovalRequest => Boolean(item));
    input.onEvent?.({
      type: "approval_pause",
      conversationId,
      runId: run.id,
      pendingApprovalIds: approvalIdsToEmit,
      approvals,
      message:
        pausedApprovalMessage ||
        `Eksekusi berhenti sementara: ${approvalIdsToEmit.length} pengajuan menunggu tinjauan manusia di Gerbang Persetujuan.`,
    });
  }

  const toolCallsSummary: AgentChatToolSummary[] = run.toolCalls.map((tc) => ({
    stepIndex: tc.stepIndex,
    toolName: tc.toolName,
    toolCategory: tc.toolCategory,
    status: tc.status,
    outcomeSummary: tc.outcomeSummary,
    durationMs: tc.durationMs,
    args: tc.args,
  }));

  const assistantMetadata: AgentChatContextMetadata = {
    currentRoute: input.currentRoute ?? null,
    activePeriodId: input.activePeriodId ?? ctx.periods[0]?.id ?? null,
    activePeriodLabel: resolvedPeriodLabel,
    adapterMode: run.adapterMode,
    modelId: run.modelId ?? null,
    fallbackUsed: Boolean(run.fallbackUsed),
    fallbackReason: run.fallbackReason ?? null,
    planSteps: run.planSteps,
    eventKind: "CHAT",
  };

  const assistantRow = await withTransaction(async (client) => {
    const inserted = await client.query<MessageRow>(
      `INSERT INTO agent_messages (
         id, conversation_id, entity_id, owner_scope, role, content,
         agent_run_id, attachment_document_ids, tool_calls_summary,
         approval_request_ids, context_metadata
       )
       VALUES ($1, $2, $3, $4, 'ASSISTANT', $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb)
       RETURNING *`,
      [
        assistantMessageId,
        conversationId,
        entityId,
        ownerScope,
        run.summary,
        run.id,
        JSON.stringify(allAttachmentIds),
        JSON.stringify(toolCallsSummary),
        JSON.stringify(run.pendingApprovalIds),
        JSON.stringify(assistantMetadata),
      ],
    );
    await client.query(
      `UPDATE agent_conversations
       SET last_message_at = now(), updated_at = now()
       WHERE id = $1 AND entity_id = $2 AND owner_scope = $3`,
      [conversationId, entityId, ownerScope],
    );
    return inserted.rows[0];
  });

  const [hydratedAssistantMessage] = await hydrateMessages(entityId, [assistantRow]);
  const updatedConvRow = await getConversationSummaryRow(
    entityId,
    ownerScope,
    conversationId,
  );
  if (!updatedConvRow) {
    throw new LedgerError("Percakapan Agen tidak ditemukan", 404);
  }
  const conversation = mapConversationSummary(updatedConvRow);

  input.onEvent?.({
    type: "message_completed",
    conversationId,
    conversation,
    userMessage: hydratedUserMessage,
    assistantMessage: hydratedAssistantMessage,
    run,
  });

  return {
    conversation,
    userMessage: hydratedUserMessage,
    assistantMessage: hydratedAssistantMessage,
    run,
  };
}
