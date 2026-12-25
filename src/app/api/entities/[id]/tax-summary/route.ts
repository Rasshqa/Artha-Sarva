import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { calculatePreliminaryTax } from "@/services/tax";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const { searchParams } = new URL(request.url);
    const periodId = searchParams.get("periodId") || undefined;

    const taxSummary = await calculatePreliminaryTax(id, periodId);
    return NextResponse.json({ taxSummary });
  } catch (err) {
    return handleApiError(err, "Gagal menghitung Ringkasan Pajak");
  }
}
