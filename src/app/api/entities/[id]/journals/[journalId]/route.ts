import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import {
  deleteDraftJournal,
  getJournalEntry,
  updateDraftJournal,
} from "@/services/ledger";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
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
    const body = await request.json();
    const entry = await updateDraftJournal(id, journalId, body);
    return NextResponse.json({ entry });
  } catch (error) {
    return handleApiError(error, "Gagal memperbarui Draf Jurnal");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; journalId: string }> },
) {
  try {
    const { id, journalId } = await context.params;
    await deleteDraftJournal(id, journalId);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error, "Gagal menghapus Draf Jurnal");
  }
}
