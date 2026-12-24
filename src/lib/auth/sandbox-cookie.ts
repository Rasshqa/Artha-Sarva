export const SANDBOX_COOKIE_NAME = "artha_sandbox_sid";
export const AUTH_COOKIE_NAME = "artha_auth_session";
export const SANDBOX_HEADER_NAME = "x-artha-sandbox-token";

export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSigningSecret(): string {
  const configured =
    process.env.SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET atau SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi di lingkungan produksi.",
    );
  }
  return "artha-sarva-dev-sandbox-secret-change-in-prod";
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function hmacSha256Hex(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSigningSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

export async function signSandboxSessionId(sessionId: string): Promise<string> {
  const sig = await hmacSha256Hex(sessionId);
  return `${sessionId}.${sig}`;
}

export async function verifySandboxSessionToken(
  token: string | undefined | null,
): Promise<string | null> {
  if (!token) return null;
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return null;
  const sessionId = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  if (!UUID_REGEX.test(sessionId) || providedSig.length !== 64) {
    return null;
  }
  const expectedSig = await hmacSha256Hex(sessionId);
  return constantTimeEqualHex(expectedSig, providedSig) ? sessionId : null;
}

export function isHttpsRequest(request?: Request): boolean {
  if (!request) return false;
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0].trim() === "https";
  }
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function getCookieSecurityOptions(request?: Request) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production" && isHttpsRequest(request),
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  };
}

export function parseCookieHeader(
  header: string | null,
): Map<string, string> {
  const result = new Map<string, string>();
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result.set(key, decodeURIComponent(rawVal));
    } catch {
      result.set(key, rawVal);
    }
  }
  return result;
}
