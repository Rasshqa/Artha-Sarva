import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { requestClosePeriod } from "@/services/ledger";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; periodId: string }> },
) {
  try {
    const { id, periodId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json();
    const approval = await requestClosePeriod(id, periodId, {
      ...body,
      requestedBy: session.actorLabel,
    });
    return NextResponse.json({ approval }, { status: 201 });
  } catch (error) {
    return handleApiError(
      error,
      "Gagal mengajukan Tutup Buku Periode Akuntansi",
    );
  }
}
