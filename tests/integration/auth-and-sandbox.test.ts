import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import { purgeExpiredSandboxes } from "@/db/seed";
import { POST as registerRoute } from "@/app/api/auth/register/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { GET as meRoute } from "@/app/api/auth/me/route";
import { POST as demoResetRoute } from "@/app/api/demo/reset/route";
import { GET as getEntitiesRoute, POST as postEntitiesRoute } from "@/app/api/entities/route";
import { GET as getEntityContextRoute } from "@/app/api/entities/[id]/context/route";
import { POST as postJournalRoute } from "@/app/api/entities/[id]/journals/route";
import { POST as submitJournalRoute } from "@/app/api/entities/[id]/journals/[journalId]/submit/route";
import { POST as decideApprovalRoute } from "@/app/api/entities/[id]/approvals/[approvalId]/decide/route";
import { GET as getAuditLogsRoute } from "@/app/api/entities/[id]/audit-logs/route";
import {
  AuthError,
  formatActorLabel,
  getAuthAdapter,
  setAuthAdapter,
} from "@/lib/auth/auth-adapter";
import {
  AUTH_COOKIE_NAME,
  SANDBOX_COOKIE_NAME,
  signSandboxSessionId,
  verifySandboxSessionToken,
} from "@/lib/auth/sandbox-cookie";
import { createEntity, getEntityContext, listEntities, resetDemoWorkspace } from "@/services/entities";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_1";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Dual-Mode Auth & Isolated Sesi Sandbox (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
  });

  afterAll(async () => {
    await closePool();
  });

  it("isolates two concurrent Sesi Sandbox sessions with independent fresh UUIDs and scoped reset", async () => {
    const scopeA = "demo:session-alpha";
    const scopeB = "demo:session-beta";

    const [entitiesA, entitiesB] = await Promise.all([
      listEntities(scopeA),
      listEntities(scopeB),
    ]);

    expect(entitiesA).toHaveLength(2);
    expect(entitiesB).toHaveLength(2);

    const idsA = new Set(entitiesA.map((e) => e.id));
    for (const e of entitiesB) {
      expect(idsA.has(e.id)).toBe(false);
    }

    // Mutate session A by creating a new Entitas
    const createdInA = await createEntity(
      {
        name: "Toko Alpha Khusus",
        taxStatus: "NON_PKP",
        taxpayerType: "ORANG_PRIBADI",
        businessType: "Kuliner",
      },
      { ownerScope: scopeA },
    );

    expect(await listEntities(scopeA)).toHaveLength(3);
    expect(await listEntities(scopeB)).toHaveLength(2);

    // Cross-scope lookup must return null
    expect(await getEntityContext(createdInA.entity.id, scopeB)).toBeNull();
    expect(await getEntityContext(createdInA.entity.id, scopeA)).not.toBeNull();

    // Resetting session A must NOT affect session B
    const resetA = await resetDemoWorkspace(scopeA);
    expect(resetA.entities).toHaveLength(2);

    const afterB = await listEntities(scopeB);
    expect(afterB.map((e) => e.id)).toEqual(entitiesB.map((e) => e.id));
  });

  it("purges Sesi Sandbox entities inactive for more than 24 hours without affecting active sandboxes or user entities", async () => {
    const staleScope = "demo:stale-session";
    const freshScope = "demo:fresh-session";
    const userScope = "user:00000000-0000-4000-8000-000000000001";

    await listEntities(staleScope);
    await listEntities(freshScope);
    const userEntity = await createEntity(
      {
        name: "CV Pengguna Tetap",
        taxStatus: "PKP",
        taxpayerType: "BADAN",
        businessType: "Distribusi",
      },
      { ownerScope: userScope },
    );

    // Backdate stale sandbox AND user entity beyond 24h
    await query(
      "UPDATE entities SET last_active_at = now() - interval '25 hours' WHERE owner_scope IN ($1, $2)",
      [staleScope, userScope],
    );

    const deletedCount = await purgeExpiredSandboxes(24);
    expect(deletedCount).toBe(2);

    // Stale sandbox rows are gone from DB
    const staleRows = await query<{ id: string }>(
      "SELECT id FROM entities WHERE owner_scope = $1",
      [staleScope],
    );
    expect(staleRows.rows).toHaveLength(0);

    // Fresh sandbox & authenticated user entities remain intact
    const freshRows = await query<{ id: string }>(
      "SELECT id FROM entities WHERE owner_scope = $1",
      [freshScope],
    );
    expect(freshRows.rows).toHaveLength(2);

    const userCtx = await getEntityContext(userEntity.entity.id, userScope);
    expect(userCtx).not.toBeNull();
    expect(userCtx?.entity.name).toBe("CV Pengguna Tetap");
  });

  it("registers, signs in, validates token, rejects duplicate/bad credentials, and signs out via Postgres AuthAdapter", async () => {
    setAuthAdapter(null);
    const adapter = getAuthAdapter();
    expect(adapter.provider).toBe("POSTGRES");

    const signedUp = await adapter.signUp({
      email: "  Budi.Santoso@Contoh.ID ",
      password: "PasswordAman123!",
      fullName: "Budi Santoso",
      role: "AKUNTAN_KJA",
    });

    expect(signedUp.user.email).toBe("budi.santoso@contoh.id");
    expect(signedUp.user.fullName).toBe("Budi Santoso");
    expect(signedUp.user.role).toBe("AKUNTAN_KJA");
    expect(formatActorLabel(signedUp.user)).toBe("Budi Santoso (Akuntan KJA)");
    expect(formatActorLabel(null)).toBe("Akuntan (Demo)");

    // Duplicate email rejected with 409
    await expect(
      adapter.signUp({
        email: "budi.santoso@contoh.id",
        password: "PasswordLain123!",
        fullName: "Budi Duplikat",
        role: "PEMILIK_UMKM",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Wrong password rejected with 401
    await expect(
      adapter.signIn({
        email: "budi.santoso@contoh.id",
        password: "SalahPassword",
      }),
    ).rejects.toBeInstanceOf(AuthError);

    // Valid token resolves user
    const resolved = await adapter.getUserByToken(signedUp.token);
    expect(resolved?.id).toBe(signedUp.user.id);

    // Sign in issues a new valid session token
    const signedIn = await adapter.signIn({
      email: "BUDI.SANTOSO@contoh.id",
      password: "PasswordAman123!",
    });
    expect(signedIn.user.id).toBe(signedUp.user.id);
    expect((await adapter.getUserByToken(signedIn.token))?.email).toBe(
      "budi.santoso@contoh.id",
    );

    // Sign out invalidates only that token
    await adapter.signOut(signedUp.token);
    expect(await adapter.getUserByToken(signedUp.token)).toBeNull();
    expect(await adapter.getUserByToken(signedIn.token)).not.toBeNull();
  });

  it("signs and verifies Sesi Sandbox cookies while rejecting tampered tokens", async () => {
    const sid = "11111111-2222-4333-8444-555555555555";
    const token = await signSandboxSessionId(sid);
    expect(await verifySandboxSessionToken(token)).toBe(sid);

    const tampered = `${sid}.deadbeef${token.split(".")[1]?.slice(8) ?? ""}`;
    expect(await verifySandboxSessionToken(tampered)).toBeNull();
    expect(await verifySandboxSessionToken("not-a-valid-token")).toBeNull();
  });

  it("enforces owner_scope isolation and real actor attribution (ignoring spoofed actor fields) across HTTP API routes", async () => {
    setAuthAdapter(null);

    const extractCookiePair = (res: Response, name: string): string => {
      const raw = res.headers.get("set-cookie") ?? "";
      const match = raw.match(new RegExp(`${name}=([^;]+)`));
      if (!match) throw new Error(`Missing Set-Cookie ${name} in ${raw}`);
      return `${name}=${match[1]}`;
    };

    // 1. Register user A (Akuntan KJA)
    const regA = await registerRoute(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Rani Wijaya",
          email: "rani@kja-contoh.id",
          password: "PasswordKuat123!",
          role: "AKUNTAN_KJA",
        }),
      }),
    );
    expect(regA.status).toBe(201);
    const cookieA = extractCookiePair(regA, AUTH_COOKIE_NAME);

    // /api/auth/me reflects authenticated user
    const meRes = await meRoute(
      new Request("http://localhost/api/auth/me", {
        headers: { cookie: cookieA },
      }),
    );
    const meData = await meRes.json();
    expect(meData.authenticated).toBe(true);
    expect(meData.actorLabel).toBe("Rani Wijaya (Akuntan KJA)");

    // Authenticated user starts with 0 Entitas (no demo auto-seed)
    const listInitA = await getEntitiesRoute(
      new Request("http://localhost/api/entities", {
        headers: { cookie: cookieA },
      }),
    );
    expect((await listInitA.json()).entities).toHaveLength(0);

    // Authenticated user cannot reset sandbox demo data
    const resetDenied = await demoResetRoute(
      new Request("http://localhost/api/demo/reset", {
        method: "POST",
        headers: { cookie: cookieA },
      }),
    );
    expect(resetDenied.status).toBe(403);

    // Create persistent Entitas with optional synthetic sample seeding
    const createA = await postEntitiesRoute(
      new Request("http://localhost/api/entities", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          name: "PT Klien Rani",
          taxStatus: "NON_PKP",
          taxpayerType: "BADAN",
          businessType: "Jasa Konsultasi",
          seedSampleData: true,
        }),
      }),
    );
    expect(createA.status).toBe(201);
    const ctxA = await createA.json();
    const entityAId = ctxA.entity.id as string;
    const periodId = ctxA.periods[0].id as string;
    const cashAcc = ctxA.accounts.find((a: { code: string }) => a.code === "1120");
    const revAcc = ctxA.accounts.find((a: { code: string }) => a.code === "4110");

    // 2. Unauthenticated request without any cookie gets 401
    const noCookieCtx = await getEntityContextRoute(
      new Request(`http://localhost/api/entities/${entityAId}/context`),
      { params: Promise.resolve({ id: entityAId }) },
    );
    expect(noCookieCtx.status).toBe(401);

    // 3. Separate Sesi Sandbox cannot read user A's Entitas (404)
    const sandboxSid = "22222222-3333-4444-8555-666666666666";
    const sandboxCookie = `${SANDBOX_COOKIE_NAME}=${await signSandboxSessionId(sandboxSid)}`;

    const crossRead = await getEntityContextRoute(
      new Request(`http://localhost/api/entities/${entityAId}/context`, {
        headers: { cookie: sandboxCookie },
      }),
      { params: Promise.resolve({ id: entityAId }) },
    );
    expect(crossRead.status).toBe(404);

    // 4. Draft -> Submit -> Approve with spoofed actor fields must record real actor label
    const draftRes = await postJournalRoute(
      new Request(`http://localhost/api/entities/${entityAId}/journals`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          periodId,
          entryDate: "2026-12-18",
          description: "Penerimaan jasa konsultasi",
          createdBy: "Spoofed Actor",
          lines: [
            { accountId: cashAcc.id, debit: 5000000, credit: 0 },
            { accountId: revAcc.id, debit: 0, credit: 5000000 },
          ],
        }),
      }),
      { params: Promise.resolve({ id: entityAId }) },
    );
    expect(draftRes.status).toBe(201);
    const { entry } = await draftRes.json();
    expect(entry.createdBy).toBe("Rani Wijaya (Akuntan KJA)");

    const submitRes = await submitJournalRoute(
      new Request(
        `http://localhost/api/entities/${entityAId}/journals/${entry.id}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: cookieA },
          body: JSON.stringify({ requestedBy: "Spoofed Submitter" }),
        },
      ),
      { params: Promise.resolve({ id: entityAId, journalId: entry.id }) },
    );
    expect(submitRes.status).toBe(201);
    const { approval } = await submitRes.json();
    expect(approval.requestedBy).toBe("Rani Wijaya (Akuntan KJA)");

    const decideRes = await decideApprovalRoute(
      new Request(
        `http://localhost/api/entities/${entityAId}/approvals/${approval.id}/decide`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: cookieA },
          body: JSON.stringify({
            decision: "APPROVE",
            actor: "Spoofed Approver",
            reason: "Bukti transfer sudah diverifikasi",
          }),
        },
      ),
      { params: Promise.resolve({ id: entityAId, approvalId: approval.id }) },
    );
    expect(decideRes.status).toBe(200);
    const decided = await decideRes.json();
    expect(decided.approval.decisionBy).toBe("Rani Wijaya (Akuntan KJA)");

    const auditRes = await getAuditLogsRoute(
      new Request(`http://localhost/api/entities/${entityAId}/audit-logs`, {
        headers: { cookie: cookieA },
      }),
      { params: Promise.resolve({ id: entityAId }) },
    );
    const { logs } = await auditRes.json();
    expect(
      logs.some(
        (l: { actor: string; action: string }) =>
          l.action === "APPROVED_POST_JOURNAL" &&
          l.actor === "Rani Wijaya (Akuntan KJA)",
      ),
    ).toBe(true);

    // 5. Logout & login preserves persistent Entitas; sandbox records "Akuntan (Demo)"
    const logoutRes = await logoutRoute(
      new Request("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { cookie: cookieA },
      }),
    );
    expect(logoutRes.status).toBe(200);

    const loginRes = await loginRoute(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "rani@kja-contoh.id",
          password: "PasswordKuat123!",
        }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const cookieA2 = extractCookiePair(loginRes, AUTH_COOKIE_NAME);
    const listAfterRelogin = await getEntitiesRoute(
      new Request("http://localhost/api/entities", {
        headers: { cookie: cookieA2 },
      }),
    );
    const entitiesAfter = (await listAfterRelogin.json()).entities;
    expect(entitiesAfter.map((e: { id: string }) => e.id)).toContain(entityAId);

    // Sandbox actor attribution check
    const sbEntitiesRes = await getEntitiesRoute(
      new Request("http://localhost/api/entities", {
        headers: { cookie: sandboxCookie },
      }),
    );
    const sbEntities = (await sbEntitiesRes.json()).entities;
    const sbCtxRes = await getEntityContextRoute(
      new Request(
        `http://localhost/api/entities/${sbEntities[0].id}/context`,
        { headers: { cookie: sandboxCookie } },
      ),
      { params: Promise.resolve({ id: sbEntities[0].id }) },
    );
    const sbCtx = await sbCtxRes.json();
    const sbDraftRes = await postJournalRoute(
      new Request(
        `http://localhost/api/entities/${sbEntities[0].id}/journals`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: sandboxCookie },
          body: JSON.stringify({
            periodId: sbCtx.periods[0].id,
            entryDate: "2026-12-19",
            description: "Catatan uji sandbox",
            createdBy: "Spoofed Sandbox User",
            lines: [
              { accountId: sbCtx.accounts.find((a: { code: string }) => a.code === "1110").id, debit: 100000, credit: 0 },
              { accountId: sbCtx.accounts.find((a: { code: string }) => a.code === "4110").id, debit: 0, credit: 100000 },
            ],
          }),
        },
      ),
      { params: Promise.resolve({ id: sbEntities[0].id }) },
    );
    expect(sbDraftRes.status).toBe(201);
    expect((await sbDraftRes.json()).entry.createdBy).toBe("Akuntan (Demo)");
  });
});
