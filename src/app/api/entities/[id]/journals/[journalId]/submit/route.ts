import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { submitJournalForApproval } from "@/services/ledger";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json().catch(() => ({}));
    const approval = await submitJournalForApproval(id, journalId, {
      ...body,
      requestedBy: session.actorLabel,
    });
    return NextResponse.json({ approval }, { status: 201 });
  } catch (error) {
    return handleApiError(
      error,
      "Gagal mengajukan Draf Jurnal ke Gerbang Persetujuan",
    );
  }
}
