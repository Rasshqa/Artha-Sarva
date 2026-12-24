import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { loadSyntheticSampleKit } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const result = await loadSyntheticSampleKit(id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal memuat Synthetic Sample Kit");
  }
}
