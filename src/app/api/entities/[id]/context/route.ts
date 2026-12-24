import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { getEntityContext } from "@/services/entities";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await requireEntityAccess(request, id);
    const context = await getEntityContext(id, session.ownerScope);
    if (!context) {
      return NextResponse.json(
        { error: "Entitas tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json(context);
  } catch (error) {
    return handleApiError(error, "Gagal memuat konteks Entitas");
  }
}
