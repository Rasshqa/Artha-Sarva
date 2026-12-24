import { type NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  SANDBOX_COOKIE_NAME,
  SANDBOX_HEADER_NAME,
  getCookieSecurityOptions,
  signSandboxSessionId,
  verifySandboxSessionToken,
} from "@/lib/auth/sandbox-cookie";

export async function middleware(request: NextRequest) {
  // Never trust a client-supplied internal sandbox header
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(SANDBOX_HEADER_NAME);

  const authCookie = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (authCookie) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const existingSandboxCookie = request.cookies.get(SANDBOX_COOKIE_NAME)?.value;
  const verifiedSid = await verifySandboxSessionToken(existingSandboxCookie);
  if (verifiedSid && existingSandboxCookie) {
    requestHeaders.set(SANDBOX_HEADER_NAME, existingSandboxCookie);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const newSid = crypto.randomUUID();
  const signedToken = await signSandboxSessionId(newSid);
  requestHeaders.set(SANDBOX_HEADER_NAME, signedToken);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.cookies.set(
    SANDBOX_COOKIE_NAME,
    signedToken,
    getCookieSecurityOptions(request),
  );
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/dokumen-agen/:path*",
    "/gerbang-persetujuan/:path*",
    "/jurnal-buku-besar/:path*",
    "/rekonsiliasi-anomali/:path*",
    "/laporan-pajak/:path*",
  ],
};
