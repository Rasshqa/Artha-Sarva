import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { runAgentOrchestrator, runAgentRequestSchema } from "@/services/agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: entityId } = await context.params;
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
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const writeEvent = (payload: unknown) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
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
          controller.close();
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
