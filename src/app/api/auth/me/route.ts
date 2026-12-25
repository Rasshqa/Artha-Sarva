import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { resolveSessionFromRequest } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await resolveSessionFromRequest(request, {
      createSandboxIfMissing: false,
    });
    if (!session) {
      return NextResponse.json({
        authenticated: false,
        mode: null,
        actorLabel: null,
        user: null,
      });
    }
    return NextResponse.json({
      authenticated: session.mode === "AUTHENTICATED",
      mode: session.mode,
      actorLabel: session.actorLabel,
      user: session.user,
    });
  } catch (error) {
    return handleApiError(error, "Gagal memuat status sesi");
  }
}
