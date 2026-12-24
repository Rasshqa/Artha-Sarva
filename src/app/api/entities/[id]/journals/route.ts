import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { createDraftJournal, listJournalEntries } from "@/services/ledger";
import type { JournalEntryStatus } from "@/types/domain";

const VALID_STATUSES = new Set<JournalEntryStatus>([
  "DRAFT",
  "PENDING_APPROVAL",
  "POSTED",
  "REJECTED",
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") as JournalEntryStatus | null;
    const status =
      statusParam && VALID_STATUSES.has(statusParam) ? statusParam : undefined;
    const entries = await listJournalEntries(id, status);
    return NextResponse.json({ entries });
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar jurnal");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json();
    const entry = await createDraftJournal(id, {
      ...body,
      createdBy: session.actorLabel,
    });
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal membuat Draf Jurnal");
  }
}
