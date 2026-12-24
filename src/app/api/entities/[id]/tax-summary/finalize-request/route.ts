import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { requestFinalizeTaxSummary } from "@/services/tax";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json().catch(() => ({}));
    const result = await requestFinalizeTaxSummary(id, {
      ...body,
      requestedBy: session.actorLabel,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err, "Gagal mengajukan finalisasi Ringkasan Pajak");
  }
}
