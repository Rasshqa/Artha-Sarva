import { NextResponse } from "next/server";
import { getEntityContext, resetDemoWorkspace } from "@/services/entities";

export async function POST() {
  try {
    const { entities, activeEntityId } = await resetDemoWorkspace();
    const activeContext = activeEntityId
      ? await getEntityContext(activeEntityId)
      : null;

    return NextResponse.json({
      entities,
      activeEntityId,
      activeContext,
      message: "Data demo berhasil dipulihkan ke kondisi awal.",
    });
  } catch (error) {
    console.error("POST /api/demo/reset error:", error);
    return NextResponse.json(
      { error: "Gagal mereset data demo" },
      { status: 500 },
    );
  }
}
