import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { listApprovalRequests } from "@/services/ledger";
import type { ApprovalRequestStatus } from "@/types/domain";

const VALID_STATUSES = new Set<ApprovalRequestStatus>([
  "PENDING",
  "APPROVED",
  "EDITED_AND_APPROVED",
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
    const statusParam = searchParams.get(
      "status",
    ) as ApprovalRequestStatus | null;
    const status =
      statusParam && VALID_STATUSES.has(statusParam) ? statusParam : undefined;
    const data = await listApprovalRequests(id, status);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Gerbang Persetujuan");
  }
}
