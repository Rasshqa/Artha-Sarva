import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import {
  attachSandboxCookie,
  resolveSessionFromRequest,
} from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getEntityContext, resetDemoWorkspace } from "@/services/entities";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await resolveSessionFromRequest(request, {
      createSandboxIfMissing: true,
    });
    if (!session || session.mode !== "SANDBOX") {
      return NextResponse.json(
        { error: "Reset Data Demo hanya tersedia pada Sesi Sandbox." },
        { status: 403 },
      );
    }

    const rateLimited = enforceRateLimit(
      request,
      "demo_reset",
      session.ownerScope,
    );
    if (rateLimited) return rateLimited;

    const { entities, activeEntityId } = await resetDemoWorkspace(
      session.ownerScope,
    );
    const activeContext = activeEntityId
      ? await getEntityContext(activeEntityId, session.ownerScope)
      : null;

    const response = NextResponse.json({
      entities,
      activeEntityId,
      activeContext,
      message: "Data demo berhasil dipulihkan ke kondisi awal.",
    });
    if (session.newSandboxSessionId) {
      await attachSandboxCookie(response, session.newSandboxSessionId, request);
    }
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal mereset data demo");
  }
}
