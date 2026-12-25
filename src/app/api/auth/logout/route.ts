import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getAuthAdapter } from "@/lib/auth/auth-adapter";
import {
  AUTH_COOKIE_NAME,
  parseCookieHeader,
} from "@/lib/auth/sandbox-cookie";
import { clearAuthCookie } from "@/lib/auth/session";
import { logAuthEvent } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const cookieMap = parseCookieHeader(request.headers.get("cookie"));
    const token = cookieMap.get(AUTH_COOKIE_NAME);
    if (token) {
      await getAuthAdapter().signOut(token);
      logAuthEvent("auth.logout.succeeded", { hadToken: true });
    }

    const response = NextResponse.json({ ok: true });
    clearAuthCookie(response, request);
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal keluar dari sesi");
  }
}
