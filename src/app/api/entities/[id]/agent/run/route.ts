import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runAgentOrchestrator, runAgentRequestSchema } from "@/services/agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: entityId } = await context.params;
    const session = await requireEntityAccess(request, entityId);
    const rateLimited = enforceRateLimit(request, "agent_run", session.ownerScope);
    if (rateLimited) return rateLimited;
    const rawBody = await request.json().catch(() => ({}));
    const parsed = runAgentRequestSchema.parse(rawBody);

    if (!parsed.stream) {
      const run = await runAgentOrchestrator(entityId, {
        triggerMode: parsed.triggerMode,
        instruction: parsed.instruction,
      });
      return NextResponse.json({ run });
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
          await runAgentOrchestrator(entityId, {
            triggerMode: parsed.triggerMode,
            instruction: parsed.instruction,
            onEvent: writeEvent,
          });
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Eksekusi Agen Pembukuan gagal";
          writeEvent({
            type: "run_error",
            runId: "",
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
    return handleApiError(error, "Gagal menjalankan Agen Pembukuan");
  }
}
