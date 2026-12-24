import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { reconcileBankMutations } from "@/services/reconciliation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const summary = await reconcileBankMutations(id, session.actorLabel);
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error, "Gagal menjalankan Rekonsiliasi Bank");
  }
}
