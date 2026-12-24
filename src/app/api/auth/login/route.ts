import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getAuthAdapter, loginSchema } from "@/lib/auth/auth-adapter";
import { attachAuthCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.parse(body);
    const session = await getAuthAdapter().signIn(parsed);

    const response = NextResponse.json({ user: session.user });
    attachAuthCookie(response, session, request);
    return response;
  } catch (error) {
    return handleApiError(error, "Gagal masuk ke akun");
  }
}
