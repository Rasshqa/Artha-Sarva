import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { DEMO_ACTOR_LABEL, getAuthAdapter } from "@/lib/auth/auth-adapter";
import {
  AUTH_COOKIE_NAME,
  SANDBOX_COOKIE_NAME,
  parseCookieHeader,
  verifySandboxSessionToken,
} from "@/lib/auth/sandbox-cookie";
import { attachSandboxCookie, clearAuthCookie } from "@/lib/auth/session";
import { logAuthEvent } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";
import { listEntities } from "@/services/entities";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rateLimited = enforceRateLimit(request, "sandbox");
    if (rateLimited) return rateLimited;
    const cookieMap = parseCookieHeader(request.headers.get("cookie"));
    const authToken = cookieMap.get(AUTH_COOKIE_NAME);
    if (authToken) {
      await getAuthAdapter().signOut(authToken);
    }

    const existingSid = await verifySandboxSessionToken(
      cookieMap.get(SANDBOX_COOKIE_NAME),
    );
    const sandboxSessionId = existingSid ?? randomUUID();
    const ownerScope = `demo:${sandboxSessionId}`;
    const entities = await listEntities(ownerScope);
    logAuthEvent("auth.sandbox.entered", { reused: Boolean(existingSid) });

    const response = NextResponse.json({
      mode: "SANDBOX",
      actorLabel: DEMO_ACTOR_LABEL,
      entities,
    });
    clearAuthCookie(response, request);
    if (!existingSid) {
      await attachSandboxCookie(response, sandboxSessionId, request);
    }
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal memulai Sesi Sandbox");
  }
}
