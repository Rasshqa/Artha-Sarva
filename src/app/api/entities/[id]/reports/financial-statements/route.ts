import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { generateFinancialStatements } from "@/services/reports";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const { searchParams } = new URL(request.url);
    const periodId = searchParams.get("periodId") || undefined;

    const statements = await generateFinancialStatements(id, periodId);
    return NextResponse.json({ statements });
  } catch (err) {
    return handleApiError(err, "Gagal menghasilkan Laporan Keuangan");
  }
}
