import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { detectLedgerAnomalies } from "@/services/anomalies";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const anomalies = await detectLedgerAnomalies(id);
    return NextResponse.json({ anomalies });
  } catch (error) {
    return handleApiError(error, "Gagal menjalankan deteksi 5 kelas Anomali");
  }
}
