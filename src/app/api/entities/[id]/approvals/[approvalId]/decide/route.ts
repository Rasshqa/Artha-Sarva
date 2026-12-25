import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { decideApprovalRequest } from "@/services/ledger";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; approvalId: string }> },
) {
  try {
    const { id, approvalId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json();
    const approval = await decideApprovalRequest(id, approvalId, {
      ...body,
      actor: session.actorLabel,
    });
    return NextResponse.json({ approval });
  } catch (error) {
    return handleApiError(error, "Gagal memproses keputusan Gerbang Persetujuan");
  }
}
