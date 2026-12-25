import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/db/pool";
import { touchOwnerScopeActivity } from "@/db/seed";
import { LedgerError } from "@/services/ledger";
import type { WorkspaceSession } from "@/types/domain";
import {
  type AuthSessionResult,
  DEMO_ACTOR_LABEL,
  formatActorLabel,
  getAuthAdapter,
} from "./auth-adapter";
import {
  AUTH_COOKIE_NAME,
  SANDBOX_COOKIE_NAME,
  SANDBOX_HEADER_NAME,
  getCookieSecurityOptions,
  parseCookieHeader,
  signSandboxSessionId,
  verifySandboxSessionToken,
} from "./sandbox-cookie";

const uuidSchema = z.string().uuid();

export interface ResolvedSession extends WorkspaceSession {
  newSandboxSessionId?: string;
}

export async function resolveSessionFromTokens(
  authToken: string | undefined | null,
  sandboxToken: string | undefined | null,
  options?: { createSandboxIfMissing?: boolean },
): Promise<ResolvedSession | null> {
  if (authToken) {
    const user = await getAuthAdapter().getUserByToken(authToken);
    if (user) {
      return {
        mode: "AUTHENTICATED",
        ownerScope: `user:${user.id}`,
        actorLabel: formatActorLabel(user),
        user,
        sandboxSessionId: null,
      };
    }
  }

  const verifiedSid = await verifySandboxSessionToken(sandboxToken);
  if (verifiedSid) {
    return {
      mode: "SANDBOX",
      ownerScope: `demo:${verifiedSid}`,
      actorLabel: DEMO_ACTOR_LABEL,
      user: null,
      sandboxSessionId: verifiedSid,
    };
  }

  if (options?.createSandboxIfMissing) {
    const sid = randomUUID();
    return {
      mode: "SANDBOX",
      ownerScope: `demo:${sid}`,
      actorLabel: DEMO_ACTOR_LABEL,
      user: null,
      sandboxSessionId: sid,
      newSandboxSessionId: sid,
    };
  }

  return null;
}

export async function resolveSessionFromRequest(
  request: Request,
  options?: { createSandboxIfMissing?: boolean },
): Promise<ResolvedSession | null> {
  const cookieMap = parseCookieHeader(request.headers.get("cookie"));
  return resolveSessionFromTokens(
    cookieMap.get(AUTH_COOKIE_NAME),
    cookieMap.get(SANDBOX_COOKIE_NAME),
    options,
  );
}

export async function getServerWorkspaceSession(): Promise<WorkspaceSession | null> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const authToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  // Middleware passes a freshly signed sandbox token via header on first visit
  // so SSR reads the exact same session id written to Set-Cookie.
  const sandboxToken =
    cookieStore.get(SANDBOX_COOKIE_NAME)?.value ??
    headerStore.get(SANDBOX_HEADER_NAME);

  const session = await resolveSessionFromTokens(authToken, sandboxToken, {
    createSandboxIfMissing: false,
  });
  return session;
}

export async function requireEntityAccess(
  request: Request,
  entityId: string,
): Promise<WorkspaceSession> {
  if (!uuidSchema.safeParse(entityId).success) {
    throw new LedgerError("ID Entitas tidak valid", 400);
  }

  const session = await resolveSessionFromRequest(request, {
    createSandboxIfMissing: false,
  });
  if (!session) {
    throw new LedgerError(
      "Sesi tidak ditemukan. Silakan masuk atau mulai Sesi Sandbox.",
      401,
    );
  }

  const res = await query<{ owner_scope: string }>(
    "SELECT owner_scope FROM entities WHERE id = $1 LIMIT 1",
    [entityId],
  );
  const row = res.rows[0];
  if (!row || row.owner_scope !== session.ownerScope) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }

  if (session.mode === "SANDBOX") {
    await touchOwnerScopeActivity(session.ownerScope);
  }

  return session;
}

export async function attachSandboxCookie(
  response: NextResponse,
  sessionId: string,
  request?: Request,
): Promise<void> {
  const signed = await signSandboxSessionId(sessionId);
  response.cookies.set(
    SANDBOX_COOKIE_NAME,
    signed,
    getCookieSecurityOptions(request),
  );
}

export function attachAuthCookie(
  response: NextResponse,
  session: AuthSessionResult,
  request?: Request,
): void {
  const base = getCookieSecurityOptions(request);
  const maxAge = Math.max(
    60,
    Math.floor((session.expiresAt.getTime() - Date.now()) / 1000),
  );
  response.cookies.set(AUTH_COOKIE_NAME, session.token, {
    ...base,
    maxAge,
  });
}

export function clearAuthCookie(
  response: NextResponse,
  request?: Request,
): void {
  const base = getCookieSecurityOptions(request);
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    ...base,
    maxAge: 0,
  });
}
