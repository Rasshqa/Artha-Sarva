import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertValidUploadSignature } from "@/lib/upload-validation";
import {
  type UploadedChatFile,
  sendConversationMessage,
  sendConversationMessageSchema,
} from "@/services/conversations";
import { LedgerError } from "@/services/ledger";
import type { SourceDocumentType } from "@/types/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_UPLOAD_FILES = 5;
const ALLOWED_DOCUMENT_TYPES = new Set<SourceDocumentType>([
  "RECEIPT",
  "INVOICE",
  "TRANSFER_PROOF",
  "BANK_STATEMENT",
  "OTHER",
]);

function parseDocumentType(raw: unknown): SourceDocumentType | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw !== "string") {
    throw new LedgerError("Tipe Dokumen Sumber tidak valid", 400);
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!ALLOWED_DOCUMENT_TYPES.has(trimmed as SourceDocumentType)) {
    throw new LedgerError(`Tipe Dokumen Sumber tidak valid: ${trimmed}`, 400);
  }
  return trimmed as SourceDocumentType;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; conversationId: string }> },
) {
  try {
    const { id: entityId, conversationId } = await context.params;
    const session = await requireEntityAccess(request, entityId);
    const chatLimited = enforceRateLimit(
      request,
      "chat_message",
      session.ownerScope,
    );
    if (chatLimited) return chatLimited;
    const contentType = request.headers.get("content-type") ?? "";

    let content = "";
    let currentRoute: string | null | undefined;
    let activePeriodId: string | null | undefined;
    let attachmentDocumentIds: string[] = [];
    let streamMode = true;
    const files: UploadedChatFile[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const rawContent = formData.get("content");
      content = typeof rawContent === "string" ? rawContent : "";
      const rawRoute = formData.get("currentRoute");
      currentRoute = typeof rawRoute === "string" && rawRoute.trim() ? rawRoute.trim() : null;
      const rawPeriodId = formData.get("activePeriodId");
      activePeriodId =
        typeof rawPeriodId === "string" && rawPeriodId.trim() ? rawPeriodId.trim() : null;
      const rawStream = formData.get("stream");
      streamMode = rawStream !== "false";
      const explicitDocType = parseDocumentType(formData.get("documentType"));

      const rawDocIds = formData.get("attachmentDocumentIds");
      if (typeof rawDocIds === "string" && rawDocIds.trim()) {
        const parsedIds = JSON.parse(rawDocIds) as unknown;
        if (Array.isArray(parsedIds)) {
          attachmentDocumentIds = parsedIds.filter(
            (v): v is string => typeof v === "string",
          );
        }
      }

      const rawFiles = [
        ...formData.getAll("files"),
        ...formData.getAll("file"),
      ];
      if (rawFiles.length > MAX_UPLOAD_FILES) {
        return NextResponse.json(
          { error: `Maksimal ${MAX_UPLOAD_FILES} lampiran per pesan` },
          { status: 400 },
        );
      }

      for (const entry of rawFiles) {
        if (!(entry instanceof File) || entry.size === 0) continue;
        if (entry.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Ukuran file melebihi batas maksimal 10 MB" },
            { status: 413 },
          );
        }
        files.push({
          fileName: entry.name || "lampiran",
          mimeType: entry.type || "application/octet-stream",
          buffer: Buffer.from(await entry.arrayBuffer()),
          documentType: explicitDocType,
        });
      }
    } else {
      const body = await request.json().catch(() => ({}));
      const parsed = sendConversationMessageSchema.parse(body);
      content = parsed.content;
      currentRoute = parsed.currentRoute;
      activePeriodId = parsed.activePeriodId;
      attachmentDocumentIds = parsed.attachmentDocumentIds;
      streamMode = parsed.stream;
    }

    if (files.length > 0) {
      const uploadLimited = enforceRateLimit(
        request,
        "upload",
        session.ownerScope,
      );
      if (uploadLimited) return uploadLimited;
    }

    for (const file of files) {
      assertValidUploadSignature({
        fileName: file.fileName,
        mimeType: file.mimeType,
        buffer: file.buffer,
      });
    }

    const validated = sendConversationMessageSchema.parse({
      content,
      currentRoute,
      activePeriodId,
      attachmentDocumentIds,
      stream: streamMode,
    });

    if (!validated.stream) {
      const result = await sendConversationMessage(
        entityId,
        session.ownerScope,
        conversationId,
        {
          content: validated.content,
          actorLabel: session.actorLabel,
          currentRoute: validated.currentRoute,
          activePeriodId: validated.activePeriodId,
          attachmentDocumentIds: validated.attachmentDocumentIds,
          files,
        },
      );
      return NextResponse.json(result);
    }

    const encoder = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream<Uint8Array>({
      cancel() {
        closed = true;
      },
      async start(controller) {
        const writeEvent = (payload: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
          } catch {
            closed = true;
          }
        };

        try {
          await sendConversationMessage(
            entityId,
            session.ownerScope,
            conversationId,
            {
              content: validated.content,
              actorLabel: session.actorLabel,
              currentRoute: validated.currentRoute,
              activePeriodId: validated.activePeriodId,
              attachmentDocumentIds: validated.attachmentDocumentIds,
              files,
              onEvent: writeEvent,
            },
          );
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Gagal memproses pesan Percakapan Agen";
          writeEvent({
            type: "error",
            conversationId,
            error: message,
          });
        } finally {
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // stream already closed/cancelled
            }
          }
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return handleApiError(error, "Gagal mengirim pesan Percakapan Agen");
  }
}
