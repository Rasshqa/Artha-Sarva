import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { getConversation } from "@/services/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; conversationId: string }> },
) {
  try {
    const { id: entityId, conversationId } = await context.params;
    const session = await requireEntityAccess(request, entityId);
    const detail = await getConversation(
      entityId,
      session.ownerScope,
      conversationId,
    );
    if (!detail) {
      return NextResponse.json(
        { error: "Percakapan Agen tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error, "Gagal memuat riwayat Percakapan Agen");
  }
}
