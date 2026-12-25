import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import {
  attachSandboxCookie,
  resolveSessionFromRequest,
} from "@/lib/auth/session";
import { createEntity, listEntities } from "@/services/entities";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await resolveSessionFromRequest(request, {
      createSandboxIfMissing: true,
    });
    if (!session) {
      return NextResponse.json(
        { error: "Gagal menyiapkan sesi" },
        { status: 401 },
      );
    }

    const entities = await listEntities(session.ownerScope);
    const response = NextResponse.json({ entities });
    if (session.newSandboxSessionId) {
      await attachSandboxCookie(response, session.newSandboxSessionId, request);
    }
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Entitas");
  }
}

export async function POST(request: Request) {
  try {
    const session = await resolveSessionFromRequest(request, {
      createSandboxIfMissing: true,
    });
    if (!session) {
      return NextResponse.json(
        { error: "Gagal menyiapkan sesi" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const context = await createEntity(body, {
      ownerScope: session.ownerScope,
      actorLabel: session.actorLabel,
    });

    const response = NextResponse.json(context, { status: 201 });
    if (session.newSandboxSessionId) {
      await attachSandboxCookie(response, session.newSandboxSessionId, request);
    }
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal membuat Entitas baru");
  }
}
