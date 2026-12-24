import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { listAgentRuns } from "@/services/agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: entityId } = await context.params;
    await requireEntityAccess(request, entityId);
    const url = new URL(request.url);
    const limitParam = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(limitParam) ? limitParam : 20;
    const runs = await listAgentRuns(entityId, limit);
    return NextResponse.json({ runs });
  } catch (error) {
    return handleApiError(error, "Gagal memuat riwayat Agen Pembukuan");
  }
}
