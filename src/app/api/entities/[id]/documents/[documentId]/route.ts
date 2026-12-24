import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { getSourceDocument } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = await context.params;
    await requireEntityAccess(request, id);
    const document = await getSourceDocument(id, documentId);
    if (!document) {
      return NextResponse.json(
        { error: "Dokumen Sumber tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json({ document });
  } catch (error) {
    return handleApiError(error, "Gagal memuat detail Dokumen Sumber");
  }
}
