import { NextResponse } from "next/server";
import { z } from "zod";
import { getEntityContext } from "@/services/entities";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "ID Entitas tidak valid" },
      { status: 400 },
    );
  }

  try {
    const context = await getEntityContext(id);
    if (!context) {
      return NextResponse.json(
        { error: "Entitas tidak ditemukan" },
        { status: 404 },
      );
    }
    return NextResponse.json(context);
  } catch (error) {
    console.error("GET /api/entities/[id]/context error:", error);
    return NextResponse.json(
      { error: "Gagal memuat konteks Entitas" },
      { status: 500 },
    );
  }
}
