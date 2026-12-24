import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createEntity, listEntities } from "@/services/entities";

export async function GET() {
  try {
    const entities = await listEntities();
    return NextResponse.json({ entities });
  } catch (error) {
    console.error("GET /api/entities error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar Entitas" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const context = await createEntity(body);
    return NextResponse.json(context, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Data Entitas tidak valid",
          details: error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }
    console.error("POST /api/entities error:", error);
    return NextResponse.json(
      { error: "Gagal membuat Entitas baru" },
      { status: 500 },
    );
  }
}
