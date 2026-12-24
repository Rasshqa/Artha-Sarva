import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { listAuditLogs } from "@/services/audit";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? "100");
    const logs = await listAuditLogs(
      id,
      Number.isFinite(limit) ? limit : 100,
    );
    return NextResponse.json({ logs });
  } catch (error) {
    return handleApiError(error, "Gagal memuat Jejak Audit");
  }
}
