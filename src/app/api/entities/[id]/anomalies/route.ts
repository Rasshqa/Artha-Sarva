import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { listAnomalies } from "@/services/anomalies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const anomalies = await listAnomalies(id);
    return NextResponse.json({ anomalies });
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Anomali");
  }
}
