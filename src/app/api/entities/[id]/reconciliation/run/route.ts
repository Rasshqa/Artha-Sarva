import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { reconcileBankMutations } from "@/services/reconciliation";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const summary = await reconcileBankMutations(id);
    return NextResponse.json({ summary });
  } catch (error) {
    return handleApiError(error, "Gagal menjalankan Rekonsiliasi Bank");
  }
}
