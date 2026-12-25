import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { proposeCorrectionForAnomaly } from "@/services/anomalies";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; anomalyId: string }> },
) {
  try {
    const { id, anomalyId } = await context.params;
    const session = await requireEntityAccess(request, id);
    const result = await proposeCorrectionForAnomaly(
      id,
      anomalyId,
      session.actorLabel,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(
      error,
      "Gagal mengajukan Jurnal Koreksi ke Gerbang Persetujuan",
    );
  }
}
