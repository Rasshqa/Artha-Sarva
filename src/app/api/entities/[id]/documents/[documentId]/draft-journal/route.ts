import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { draftJournalFromDocument } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = (await request.json().catch(() => ({}))) as {
      submitForApproval?: boolean;
    };
    const result = await draftJournalFromDocument(id, documentId, {
      submitForApproval: Boolean(body.submitForApproval),
      actor: session.actorLabel,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal membuat Draf Jurnal dari Dokumen Sumber");
  }
}
