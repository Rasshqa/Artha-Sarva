import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getAuthAdapter, registerSchema } from "@/lib/auth/auth-adapter";
import { attachAuthCookie } from "@/lib/auth/session";
import { logAuthEvent } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rateLimited = enforceRateLimit(request, "auth");
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = registerSchema.parse(body);
    const session = await getAuthAdapter().signUp(parsed);
    logAuthEvent("auth.register.succeeded", {
      userId: session.user.id,
      role: session.user.role,
    });

    const response = NextResponse.json({ user: session.user }, { status: 201 });
    attachAuthCookie(response, session, request);
    return response;
  } catch (error) {
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 400;
    logAuthEvent("auth.register.failed", { statusCode }, "warn");
    return handleApiError(error, "Gagal mendaftarkan akun baru");
  }
}
