import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  deleteDraftJournal,
  getJournalEntry,
  updateDraftJournal,
} from "@/services/ledger";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
    await requireEntityAccess(request, id);
    const entry = await getJournalEntry(id, journalId);
    if (!entry) {
      return NextResponse.json(
        { error: "Jurnal tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json({ entry });
  } catch (error) {
    return handleApiError(error, "Gagal memuat detail jurnal");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json();
    const entry = await updateDraftJournal(id, journalId, {
      ...body,
      updatedBy: session.actorLabel,
    });
    return NextResponse.json({ entry });
  } catch (error) {
    return handleApiError(error, "Gagal memperbarui Draf Jurnal");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
    const session = await requireEntityAccess(request, id);
    await deleteDraftJournal(id, journalId, session.actorLabel);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error, "Gagal menghapus Draf Jurnal");
  }
}
