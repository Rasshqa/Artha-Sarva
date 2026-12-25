import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { loadSyntheticSampleKit } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const rateLimited = enforceRateLimit(request, "upload", session.ownerScope);
    if (rateLimited) return rateLimited;
    const result = await loadSyntheticSampleKit(id, {
      actorLabel: session.actorLabel,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal memuat Synthetic Sample Kit");
  }
}
