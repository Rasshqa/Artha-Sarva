import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  createConversation,
  createConversationSchema,
  listConversations,
} from "@/services/conversations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: entityId } = await context.params;
    const session = await requireEntityAccess(request, entityId);
    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(limitParam) ? limitParam : 30;
    const conversations = await listConversations(
      entityId,
      session.ownerScope,
      limit,
    );
    return NextResponse.json({ conversations });
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Percakapan Agen");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: entityId } = await context.params;
    const session = await requireEntityAccess(request, entityId);
    const rawBody = await request.json().catch(() => ({}));
    const parsed = createConversationSchema.parse(rawBody);
    const conversation = await createConversation(entityId, session.ownerScope, {
      title: parsed.title,
      createdBy: session.actorLabel,
    });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal membuat Percakapan Agen baru");
  }
}
