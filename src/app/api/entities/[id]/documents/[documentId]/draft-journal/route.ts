import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { draftJournalFromDocument } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      submitForApproval?: boolean;
      actor?: string;
    };
    const result = await draftJournalFromDocument(id, documentId, {
      submitForApproval: Boolean(body.submitForApproval),
      actor: body.actor,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal membuat Draf Jurnal dari Dokumen Sumber");
  }
}
