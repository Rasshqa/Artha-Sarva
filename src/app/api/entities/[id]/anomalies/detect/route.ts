import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { detectLedgerAnomalies } from "@/services/anomalies";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const anomalies = await detectLedgerAnomalies(id, session.actorLabel);
    return NextResponse.json({ anomalies });
  } catch (error) {
    return handleApiError(error, "Gagal menjalankan deteksi 5 kelas Anomali");
  }
}
