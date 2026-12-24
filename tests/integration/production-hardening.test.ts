import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postLoginRoute } from "@/app/api/auth/login/route";
import { POST as postRegisterRoute } from "@/app/api/auth/register/route";
import { POST as postSandboxRoute } from "@/app/api/auth/sandbox/route";
import { POST as postDemoResetRoute } from "@/app/api/demo/reset/route";
import { POST as postAgentRunRoute } from "@/app/api/entities/[id]/agent/run/route";
import { POST as postBankMutationsRoute } from "@/app/api/entities/[id]/bank-mutations/route";
import { POST as postConversationMessagesRoute } from "@/app/api/entities/[id]/conversations/[conversationId]/messages/route";
import { POST as postDocumentsRoute } from "@/app/api/entities/[id]/documents/route";
import { GET as getHealthRoute } from "@/app/api/health/route";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import { setGeminiAdapter, StubGeminiAdapter } from "@/lib/ai/gemini-adapter";
import { handleApiError } from "@/lib/api-error";
import {
  SANDBOX_COOKIE_NAME,
  signSandboxSessionId,
} from "@/lib/auth/sandbox-cookie";
import { logApiError, logAuthEvent, logEvent } from "@/lib/logger";
import { toIsoDate } from "@/lib/format";
import {
  resetRateLimiter,
  setRateLimitOverridesForTests,
} from "@/lib/rate-limit";
import { createConversation } from "@/services/conversations";
import { listSourceDocuments } from "@/services/documents";
import { listEntities } from "@/services/entities";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_3";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

async function sandboxCookieHeader(sessionId: string): Promise<string> {
  const token = await signSandboxSessionId(sessionId);
  return `${SANDBOX_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

const VALID_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_WEBP = Buffer.concat([
  Buffer.from("RIFF", "ascii"),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP", "ascii"),
  Buffer.from("VP8 ", "ascii"),
]);
const VALID_PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n", "utf8");
const VALID_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);

describe("Structured JSON Logger", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("emits single-line JSON entries and redacts sensitive fields and DB credentials", () => {
    const infoSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logAuthEvent("auth.login.succeeded", {
      userId: "user-123",
      password: "super-secret-password",
      token: "raw-session-token",
      cookie: "artha_auth=secret",
      note: "connected to postgresql://admin:mySecretPass@db.supabase.co:5432/postgres",
    });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const parsedInfo = JSON.parse(String(infoSpy.mock.calls[0]?.[0]));
    expect(parsedInfo.level).toBe("info");
    expect(parsedInfo.event).toBe("auth.login.succeeded");
    expect(typeof parsedInfo.timestamp).toBe("string");
    expect(parsedInfo.userId).toBe("user-123");
    expect(parsedInfo.password).toBe("[REDACTED]");
    expect(parsedInfo.token).toBe("[REDACTED]");
    expect(parsedInfo.cookie).toBe("[REDACTED]");
    expect(parsedInfo.note).not.toContain("mySecretPass");
    expect(parsedInfo.note).not.toContain("admin:");
    expect(parsedInfo.note).toContain("[REDACTED_URL]");

    logApiError(
      "api.unhandled_error",
      new Error("connection failed for postgres://user:pass99@10.0.0.5:5432/db"),
      { route: "/api/entities", apiKey: "AIzaSySecretKey" },
    );

    expect(errSpy).toHaveBeenCalledTimes(1);
    const parsedErr = JSON.parse(String(errSpy.mock.calls[0]?.[0]));
    expect(parsedErr.level).toBe("error");
    expect(parsedErr.event).toBe("api.unhandled_error");
    expect(parsedErr.route).toBe("/api/entities");
    expect(parsedErr.apiKey).toBe("[REDACTED]");
    expect(parsedErr.errorMessage).not.toContain("pass99");
    expect(parsedErr.errorMessage).toContain("[REDACTED_URL]");

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    logEvent("warn", "custom.warning", { attempt: 3 });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const parsedWarn = JSON.parse(String(warnSpy.mock.calls[0]?.[0]));
    expect(parsedWarn.level).toBe("warn");
    expect(parsedWarn.event).toBe("custom.warning");
    expect(parsedWarn.attempt).toBe(3);
  });
});

describe("Magic-Byte Upload Validation (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
  });

  afterAll(async () => {
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
    await closePool();
  });

  it("rejects spoofed PNG, JPEG, WebP, PDF, and ZIP/XLSX uploads with HTTP 400 before storage", async () => {
    const sid = randomUUID();
    const ownerScope = `demo:${sid}`;
    const [entity] = await listEntities(ownerScope);
    const cookie = await sandboxCookieHeader(sid);
    const spoofed = Buffer.from("not-really-binary-content", "utf8");

    const cases = [
      { fileName: "nota.png", mimeType: "image/png" },
      { fileName: "nota.jpg", mimeType: "image/jpeg" },
      { fileName: "nota.webp", mimeType: "image/webp" },
      { fileName: "faktur.pdf", mimeType: "application/pdf" },
      {
        fileName: "mutasi.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      { fileName: "arsip.zip", mimeType: "application/zip" },
      // Extension spoofing with octet-stream MIME
      { fileName: "disguised.pdf", mimeType: "application/octet-stream" },
    ];

    for (const c of cases) {
      const form = new FormData();
      form.append(
        "file",
        new File([spoofed], c.fileName, { type: c.mimeType }),
      );
      const res = await postDocumentsRoute(
        new Request(`http://localhost/api/entities/${entity.id}/documents`, {
          method: "POST",
          headers: { cookie },
          body: form,
        }),
        { params: Promise.resolve({ id: entity.id }) },
      );
      expect(res.status, `${c.fileName} (${c.mimeType})`).toBe(400);
    }

    // Bank mutations XLSX spoof also rejected with HTTP 400
    const bankForm = new FormData();
    bankForm.append(
      "file",
      new File([spoofed], "rekening.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    const bankRes = await postBankMutationsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/bank-mutations`, {
        method: "POST",
        headers: { cookie },
        body: bankForm,
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(bankRes.status).toBe(400);

    // Multipart Percakapan Agen attachment spoof also rejected with HTTP 400
    const conv = await createConversation(entity.id, ownerScope, {
      title: "Tes Magic Byte",
      createdBy: "Pengguna Demo",
    });
    const chatForm = new FormData();
    chatForm.append("content", "Tolong catat nota ini");
    chatForm.append("stream", "false");
    chatForm.append(
      "files",
      new File([spoofed], "palsu.png", { type: "image/png" }),
    );
    const chatRes = await postConversationMessagesRoute(
      new Request(
        `http://localhost/api/entities/${entity.id}/conversations/${conv.id}/messages`,
        {
          method: "POST",
          headers: { cookie },
          body: chatForm,
        },
      ),
      { params: Promise.resolve({ id: entity.id, conversationId: conv.id }) },
    );
    expect(chatRes.status).toBe(400);

    // Nothing was persisted to source_documents or agent_messages
    const docs = await listSourceDocuments(entity.id);
    expect(docs).toHaveLength(0);
    const msgRes = await query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM agent_messages WHERE conversation_id = $1",
      [conv.id],
    );
    expect(msgRes.rows[0]?.count).toBe(0);
  });

  it("accepts uploads whose binary magic bytes match PNG, JPEG, WebP, PDF, and ZIP/XLSX", async () => {
    const sid = randomUUID();
    const ownerScope = `demo:${sid}`;
    const [entity] = await listEntities(ownerScope);
    const cookie = await sandboxCookieHeader(sid);

    const validCases = [
      { fileName: "nota.png", mimeType: "image/png", buf: VALID_PNG },
      { fileName: "nota.jpg", mimeType: "image/jpeg", buf: VALID_JPEG },
      { fileName: "nota.webp", mimeType: "image/webp", buf: VALID_WEBP },
      { fileName: "faktur.pdf", mimeType: "application/pdf", buf: VALID_PDF },
      {
        fileName: "arsip.zip",
        mimeType: "application/zip",
        buf: VALID_ZIP,
      },
    ];

    for (const c of validCases) {
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(c.buf)], c.fileName, { type: c.mimeType }),
      );
      const res = await postDocumentsRoute(
        new Request(`http://localhost/api/entities/${entity.id}/documents`, {
          method: "POST",
          headers: { cookie },
          body: form,
        }),
        { params: Promise.resolve({ id: entity.id }) },
      );
      expect(res.status, `${c.fileName}`).toBe(201);
    }
  });
});

describe("Sliding-Window Rate Limiting (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    resetRateLimiter();
    setRateLimitOverridesForTests(null);
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    resetRateLimiter();
    setRateLimitOverridesForTests(null);
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
    await closePool();
  });

  it("enforces HTTP 429 with Retry-After and Indonesian message across agent, chat, upload, auth, and demo reset routes", async () => {
    const sid = randomUUID();
    const ownerScope = `demo:${sid}`;
    const [entity] = await listEntities(ownerScope);
    const cookie = await sandboxCookieHeader(sid);
    const conv = await createConversation(entity.id, ownerScope, {
      title: "Tes Rate Limit",
      createdBy: "Pengguna Demo",
    });

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    setRateLimitOverridesForTests({
      agent_run: { sessionLimit: 1, ipLimit: 10, windowMs: 60_000 },
      chat_message: { sessionLimit: 1, ipLimit: 10, windowMs: 60_000 },
      upload: { sessionLimit: 1, ipLimit: 10, windowMs: 60_000 },
      auth: { ipLimit: 1, windowMs: 60_000 },
      demo_reset: { sessionLimit: 1, ipLimit: 10, windowMs: 60_000 },
    });

    const assertLimited = async (res: Response, label: string) => {
      expect(res.status, label).toBe(429);
      const retryAfter = Number(res.headers.get("retry-after"));
      expect(retryAfter, `${label} Retry-After`).toBeGreaterThanOrEqual(1);
      const body = (await res.json()) as { error?: string };
      expect(body.error, `${label} message`).toMatch(/terlalu sering|tunggu/i);
    };

    // 1. Agent run
    const agentReq = () =>
      postAgentRunRoute(
        new Request(`http://localhost/api/entities/${entity.id}/agent/run`, {
          method: "POST",
          headers: { cookie, "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
          body: JSON.stringify({ instruction: "cek pajak", stream: false }),
        }),
        { params: Promise.resolve({ id: entity.id }) },
      );
    expect((await agentReq()).status).toBe(200);
    await assertLimited(await agentReq(), "agent_run");

    // 2. Percakapan Agen message
    const chatReq = () =>
      postConversationMessagesRoute(
        new Request(
          `http://localhost/api/entities/${entity.id}/conversations/${conv.id}/messages`,
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
            body: JSON.stringify({ content: "halo arva", stream: false }),
          },
        ),
        { params: Promise.resolve({ id: entity.id, conversationId: conv.id }) },
      );
    expect((await chatReq()).status).toBe(200);
    await assertLimited(await chatReq(), "chat_message");

    // 3. Dokumen Sumber upload
    const docReq = () => {
      const form = new FormData();
      form.append(
        "file",
        new File([new Uint8Array(VALID_PNG)], "nota.png", { type: "image/png" }),
      );
      return postDocumentsRoute(
        new Request(`http://localhost/api/entities/${entity.id}/documents`, {
          method: "POST",
          headers: { cookie, "x-forwarded-for": "10.0.0.1" },
          body: form,
        }),
        { params: Promise.resolve({ id: entity.id }) },
      );
    };
    expect((await docReq()).status).toBe(201);
    await assertLimited(await docReq(), "upload");

    // 4. Auth login + register share auth bucket keyed by IP
    const loginRes1 = await postLoginRoute(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({ email: "nobody@example.com", password: "wrongpassword" }),
      }),
    );
    expect(loginRes1.status).toBe(401);
    const regRes2 = await postRegisterRoute(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          email: "baru@example.com",
          password: "password123",
          fullName: "Uji Coba",
          role: "PEMILIK_UMKM",
        }),
      }),
    );
    await assertLimited(regRes2, "auth");

    // 5. Demo reset
    const resetReq = () =>
      postDemoResetRoute(
        new Request("http://localhost/api/demo/reset", {
          method: "POST",
          headers: { cookie, "x-forwarded-for": "10.0.0.1" },
        }),
      );
    expect((await resetReq()).status).toBe(200);
    await assertLimited(await resetReq(), "demo_reset");

    const loggedEvents = warnSpy.mock.calls.map((c) => JSON.parse(String(c[0])));
    const rateLimitLogs = loggedEvents.filter((e) => e.event === "rate_limit.exceeded");
    expect(rateLimitLogs.length).toBeGreaterThanOrEqual(5);
  });

  it("enforces real default demo_reset sliding-window threshold without overrides", async () => {
    const sid = randomUUID();
    const cookie = await sandboxCookieHeader(sid);
    await listEntities(`demo:${sid}`);

    let hit429 = false;
    for (let i = 0; i < 20; i++) {
      const res = await postDemoResetRoute(
        new Request("http://localhost/api/demo/reset", {
          method: "POST",
          headers: { cookie, "x-forwarded-for": "10.0.0.99" },
        }),
      );
      if (res.status === 429) {
        expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
        hit429 = true;
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(hit429).toBe(true);
  });
});

describe("GET /api/health (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    setGeminiAdapter(null);
    process.env.DATABASE_URL = TEST_DB_URL;
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");
    await closePool();
  });

  it("returns 200 with DB latency, latest migration, AI adapter mode (STUB/LIVE), and zero secrets", async () => {
    setGeminiAdapter(new StubGeminiAdapter());
    const stubRes = await getHealthRoute();
    expect(stubRes.status).toBe(200);
    expect(stubRes.headers.get("cache-control")).toBe("no-store");
    const stubText = await stubRes.text();
    const stubJson = JSON.parse(stubText) as {
      status: string;
      database: { status: string; latencyMs: number; latestMigration: string | null };
      ai: { mode: string };
    };
    expect(stubJson.status).toBe("ok");
    expect(stubJson.database.status).toBe("up");
    expect(stubJson.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(stubJson.database.latestMigration).toMatch(/^\d+_.*\.sql$/);
    expect(stubJson.ai.mode).toBe("STUB");
    expect(stubText).not.toContain("postgresql://");
    expect(stubText).not.toContain("arthasarva");
    expect(stubText).not.toContain("55432");

    // Verify LIVE reporting without hitting live Gemini
    setGeminiAdapter({
      isStub: false,
      modelId: "gemini-2.5-flash",
      generateText: async () => "ok",
      generateStructured: async ({ fallback }) => fallback,
      runAgentLoop: async () => ({ text: "ok" }),
    });
    const liveRes = await getHealthRoute();
    expect(liveRes.status).toBe(200);
    const liveJson = (await liveRes.json()) as { ai: { mode: string } };
    expect(liveJson.ai.mode).toBe("LIVE");
    setGeminiAdapter(null);
  });

  it("returns 503 without leaking credentials when PostgreSQL is unreachable", async () => {
    const prevUrl = process.env.DATABASE_URL;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.DATABASE_URL =
      "postgresql://secretuser:ultraSecretPass123@127.0.0.1:1/unreachable";
    try {
      const res = await getHealthRoute();
      expect(res.status).toBe(503);
      const raw = await res.text();
      const body = JSON.parse(raw) as {
        status: string;
        database: { status: string; latestMigration: string | null };
      };
      expect(body.status).toBe("error");
      expect(body.database.status).toBe("down");
      expect(body.database.latestMigration).toBeNull();
      expect(raw).not.toContain("secretuser");
      expect(raw).not.toContain("ultraSecretPass123");
      expect(raw).not.toContain("127.0.0.1");
      expect(raw).not.toContain("postgresql://");
      expect(errSpy).toHaveBeenCalled();
    } finally {
      process.env.DATABASE_URL = prevUrl;
      await closePool();
    }
  });

  it("emits structured JSON logs for API errors, auth events, and agent executions without secrets", async () => {
    resetRateLimiter();
    setRateLimitOverridesForTests(null);
    await query("DELETE FROM entities");
    await query("DELETE FROM app_users");

    const infoSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // 1. handleApiError logs structured JSON for 500
    const errRes = handleApiError(
      new Error("boom postgresql://admin:secretpw@db:5432/app"),
      "Gagal memproses permintaan",
    );
    expect(errRes.status).toBe(500);
    const errLines = errSpy.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(
      errLines.some(
        (e) =>
          e.event === "api.unhandled_error" &&
          !JSON.stringify(e).includes("secretpw"),
      ),
    ).toBe(true);

    // 2. Auth register + login failure
    const regRes = await postRegisterRoute(
      new Request("http://localhost/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.5" },
        body: JSON.stringify({
          email: "logger-test@example.com",
          password: "myVerySecretPassword!",
          fullName: "Penguji Log",
          role: "PEMILIK_UMKM",
        }),
      }),
    );
    expect(regRes.status).toBe(201);

    const badLogin = await postLoginRoute(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.1.5" },
        body: JSON.stringify({
          email: "logger-test@example.com",
          password: "wrongPasswordAttempt!",
        }),
      }),
    );
    expect(badLogin.status).toBe(401);

    const infoRaw = infoSpy.mock.calls.map((c) => String(c[0])).join("\n");
    const warnRaw = warnSpy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(infoRaw).not.toContain("myVerySecretPassword!");
    expect(warnRaw).not.toContain("wrongPasswordAttempt!");
    expect(
      infoSpy.mock.calls
        .map((c) => JSON.parse(String(c[0])))
        .some((e) => e.event === "auth.register.succeeded"),
    ).toBe(true);
    expect(
      warnSpy.mock.calls
        .map((c) => JSON.parse(String(c[0])))
        .some((e) => e.event === "auth.login.failed"),
    ).toBe(true);

    // 3. Agent run emits structured start + complete logs
    const sid = randomUUID();
    const [entity] = await listEntities(`demo:${sid}`);
    const cookie = await sandboxCookieHeader(sid);
    const runRes = await postAgentRunRoute(
      new Request(`http://localhost/api/entities/${entity.id}/agent/run`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json", "x-forwarded-for": "10.0.1.6" },
        body: JSON.stringify({ instruction: "cek pajak", stream: false }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(runRes.status).toBe(200);
    const allInfo = infoSpy.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(allInfo.some((e) => e.event === "agent.run.started")).toBe(true);
    expect(allInfo.some((e) => e.event === "agent.run.completed")).toBe(true);
  });

  it("returns 400 for malformed attachmentDocumentIds JSON and invalid documentType", async () => {
    const sid = randomUUID();
    const [entity] = await listEntities(`demo:${sid}`);
    const cookie = await sandboxCookieHeader(sid);
    const conv = await createConversation(entity.id, `demo:${sid}`, {
      createdBy: "Penguji",
    });

    const form = new FormData();
    form.set("content", "Cek lampiran");
    form.set("attachmentDocumentIds", "{bukan-json");
    form.set("stream", "false");

    const badJsonRes = await postConversationMessagesRoute(
      new Request(
        `http://localhost/api/entities/${entity.id}/conversations/${conv.id}/messages`,
        {
          method: "POST",
          headers: { cookie, "x-forwarded-for": "10.0.2.1" },
          body: form,
        },
      ),
      { params: Promise.resolve({ id: entity.id, conversationId: conv.id }) },
    );
    expect(badJsonRes.status).toBe(400);

    const badDocTypeForm = new FormData();
    badDocTypeForm.set(
      "file",
      new File([VALID_PNG], "nota.png", { type: "image/png" }),
    );
    badDocTypeForm.set("documentType", "FAKTUR_PALSU");

    const badDocTypeRes = await postDocumentsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents`, {
        method: "POST",
        headers: { cookie, "x-forwarded-for": "10.0.2.2" },
        body: badDocTypeForm,
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(badDocTypeRes.status).toBe(400);
  });

  it("accepts valid GIF87a/GIF89a uploads and rejects spoofed GIF magic bytes", async () => {
    const sid = randomUUID();
    const [entity] = await listEntities(`demo:${sid}`);
    const cookie = await sandboxCookieHeader(sid);
    const validGif87 = Buffer.concat([
      Buffer.from("GIF87a", "ascii"),
      Buffer.from([0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x3b]),
    ]);
    const validGif89 = Buffer.concat([
      Buffer.from("GIF89a", "ascii"),
      Buffer.from([0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x3b]),
    ]);

    for (const [name, buf] of [
      ["ok87.gif", validGif87],
      ["ok89.gif", validGif89],
    ] as const) {
      const form = new FormData();
      form.set("file", new File([buf], name, { type: "image/gif" }));
      form.set("documentType", "RECEIPT");
      const okRes = await postDocumentsRoute(
        new Request(`http://localhost/api/entities/${entity.id}/documents`, {
          method: "POST",
          headers: { cookie, "x-forwarded-for": "10.0.2.3" },
          body: form,
        }),
        { params: Promise.resolve({ id: entity.id }) },
      );
      expect(okRes.status).toBe(201);
    }

    const fakeForm = new FormData();
    fakeForm.set(
      "file",
      new File([Buffer.from("not-a-gif")], "fake.gif", { type: "image/gif" }),
    );
    const badRes = await postDocumentsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents`, {
        method: "POST",
        headers: { cookie, "x-forwarded-for": "10.0.2.4" },
        body: fakeForm,
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(badRes.status).toBe(400);
  });

  it("throws when signing sandbox cookies in production without SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY", async () => {
    const prevSessionSecret = process.env.SESSION_SECRET;
    const prevServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.SESSION_SECRET;
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      await expect(signSandboxSessionId(randomUUID())).rejects.toThrow(
        /SESSION_SECRET/,
      );
    } finally {
      vi.unstubAllEnvs();
      if (prevSessionSecret !== undefined) process.env.SESSION_SECRET = prevSessionSecret;
      if (prevServiceRole !== undefined) {
        process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceRole;
      }
    }
  });

  it("rate-limits POST /api/auth/sandbox per IP", async () => {
    resetRateLimiter();
    setRateLimitOverridesForTests({
      sandbox: { windowMs: 60_000, ipLimit: 1 },
    });
    try {
      const first = await postSandboxRoute(
        new Request("http://localhost/api/auth/sandbox", {
          method: "POST",
          headers: { "x-forwarded-for": "10.0.2.9" },
        }),
      );
      expect(first.status).toBe(200);

      const second = await postSandboxRoute(
        new Request("http://localhost/api/auth/sandbox", {
          method: "POST",
          headers: { "x-forwarded-for": "10.0.2.9" },
        }),
      );
      expect(second.status).toBe(429);
    } finally {
      setRateLimitOverridesForTests(null);
      resetRateLimiter();
    }
  });

  it("formats local-midnight Date instances without UTC day shift in toIsoDate", () => {
    const localMidnight = new Date(2026, 11, 15, 0, 0, 0, 0);
    expect(toIsoDate(localMidnight)).toBe("2026-12-15");
    expect(toIsoDate("2026-12-15T23:59:59Z")).toBe("2026-12-15");
  });
});
