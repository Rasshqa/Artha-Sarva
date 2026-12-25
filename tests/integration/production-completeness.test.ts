import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getDocumentFileRoute } from "@/app/api/entities/[id]/documents/[documentId]/file/route";
import { GET as getDocumentDetailRoute } from "@/app/api/entities/[id]/documents/[documentId]/route";
import {
  GET as getAccountsRoute,
  POST as postAccountsRoute,
} from "@/app/api/entities/[id]/accounts/route";
import { POST as postJournalRoute } from "@/app/api/entities/[id]/journals/route";
import { GET as getAuditLogsRoute } from "@/app/api/entities/[id]/audit-logs/route";
import {
  GET as getPeriodsRoute,
  POST as postPeriodsRoute,
} from "@/app/api/entities/[id]/periods/route";
import { runMigrations } from "@/db/migrate";
import { closePool, query } from "@/db/pool";
import {
  SANDBOX_COOKIE_NAME,
  signSandboxSessionId,
} from "@/lib/auth/sandbox-cookie";
import { uploadAndExtractSourceDocument } from "@/services/documents";
import { createEntity, listEntities } from "@/services/entities";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_4";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

async function sandboxCookieHeader(sessionId: string): Promise<string> {
  const token = await signSandboxSessionId(sessionId);
  return `${SANDBOX_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

// Minimal valid 1x1 PNG bytes
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const TINY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8",
);

describe("Dokumen Sumber Preview & Metadata API (Postgres Integration)", () => {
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

  it("serves previewable image, PDF, text, and CSV Dokumen Sumber inline with nosniff", async () => {
    const sid = randomUUID();
    const ownerScope = `demo:${sid}`;
    const [entity] = await listEntities(ownerScope);
    const cookie = await sandboxCookieHeader(sid);

    const pngDoc = await uploadAndExtractSourceDocument(entity.id, {
      fileName: 'nota "kopi"\r\n.png',
      mimeType: "image/png",
      buffer: TINY_PNG,
      documentType: "RECEIPT",
    });
    const pdfDoc = await uploadAndExtractSourceDocument(entity.id, {
      fileName: "faktur-pemasok.pdf",
      mimeType: "application/pdf",
      buffer: TINY_PDF,
      documentType: "INVOICE",
    });
    const txtDoc = await uploadAndExtractSourceDocument(entity.id, {
      fileName: "catatan-belanja.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Nota Kopi Rp 50.000", "utf8"),
      documentType: "OTHER",
    });
    const csvDoc = await uploadAndExtractSourceDocument(entity.id, {
      fileName: "mutasi-bca.csv",
      mimeType: "text/csv; charset=utf-8",
      buffer: Buffer.from("tanggal,keterangan,nominal\n2026-12-10,Kopi,50000\n", "utf8"),
      documentType: "BANK_STATEMENT",
    });

    const pngRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents/${pngDoc.id}/file`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id, documentId: pngDoc.id }) },
    );
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toBe("image/png");
    expect(pngRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(pngRes.headers.get("content-disposition")).toMatch(/^inline; filename="[^"\r\n]+"$/);
    expect(Buffer.from(await pngRes.arrayBuffer())).toEqual(TINY_PNG);

    const pdfRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents/${pdfDoc.id}/file`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id, documentId: pdfDoc.id }) },
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
    expect(pdfRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(pdfRes.headers.get("content-disposition")).toContain("inline;");

    const txtRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents/${txtDoc.id}/file`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id, documentId: txtDoc.id }) },
    );
    expect(txtRes.status).toBe(200);
    expect(txtRes.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(txtRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await txtRes.text()).toBe("Nota Kopi Rp 50.000");

    const csvRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents/${csvDoc.id}/file`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id, documentId: csvDoc.id }) },
    );
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(csvRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await csvRes.text()).toContain("tanggal,keterangan,nominal");

    // Metadata endpoint returns the document JSON
    const detailRes = await getDocumentDetailRoute(
      new Request(`http://localhost/api/entities/${entity.id}/documents/${pngDoc.id}`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id, documentId: pngDoc.id }) },
    );
    expect(detailRes.status).toBe(200);
    const detailJson = (await detailRes.json()) as { document: { id: string } };
    expect(detailJson.document.id).toBe(pngDoc.id);
  });

  it("rejects cross-owner_scope, cross-Entitas, unauthenticated, and disallowed MIME preview requests", async () => {
    const sidA = randomUUID();
    const sidB = randomUUID();
    const [entityA] = await listEntities(`demo:${sidA}`);
    const [entityB] = await listEntities(`demo:${sidB}`);
    const secondInA = await createEntity(
      { name: "Entitas Kedua A", taxStatus: "NON_PKP" },
      { ownerScope: `demo:${sidA}` },
    );

    const cookieA = await sandboxCookieHeader(sidA);
    const cookieB = await sandboxCookieHeader(sidB);

    const docInA = await uploadAndExtractSourceDocument(entityA.id, {
      fileName: "nota-rahasia.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
      documentType: "RECEIPT",
    });

    // Unauthenticated -> 401
    const unauthRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/documents/${docInA.id}/file`),
      { params: Promise.resolve({ id: entityA.id, documentId: docInA.id }) },
    );
    expect(unauthRes.status).toBe(401);

    // Cross owner_scope -> 404
    const crossScopeRes = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/documents/${docInA.id}/file`, {
        headers: { cookie: cookieB },
      }),
      { params: Promise.resolve({ id: entityA.id, documentId: docInA.id }) },
    );
    expect(crossScopeRes.status).toBe(404);

    // Cross owner_scope metadata -> 404
    const crossScopeDetail = await getDocumentDetailRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/documents/${docInA.id}`, {
        headers: { cookie: cookieB },
      }),
      { params: Promise.resolve({ id: entityA.id, documentId: docInA.id }) },
    );
    expect(crossScopeDetail.status).toBe(404);

    // Cross Entitas within same owner_scope -> 404
    const crossEntityRes = await getDocumentFileRoute(
      new Request(
        `http://localhost/api/entities/${secondInA.entity.id}/documents/${docInA.id}/file`,
        { headers: { cookie: cookieA } },
      ),
      { params: Promise.resolve({ id: secondInA.entity.id, documentId: docInA.id }) },
    );
    expect(crossEntityRes.status).toBe(404);

    // Cross Entitas in different scope using B's entityId -> 404
    const crossEntityB = await getDocumentFileRoute(
      new Request(`http://localhost/api/entities/${entityB.id}/documents/${docInA.id}/file`, {
        headers: { cookie: cookieB },
      }),
      { params: Promise.resolve({ id: entityB.id, documentId: docInA.id }) },
    );
    expect(crossEntityB.status).toBe(404);

    // Disallowed MIME types (SVG, HTML, XLSX) must NOT render inline
    for (const [name, mime] of [
      ["xss.svg", "image/svg+xml"],
      ["page.html", "text/html"],
      ["mutasi.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ] as const) {
      const badDoc = await uploadAndExtractSourceDocument(entityA.id, {
        fileName: name,
        mimeType: mime,
        buffer:
          name.endsWith(".xlsx")
            ? Buffer.concat([
                Buffer.from([0x50, 0x4b, 0x03, 0x04]),
                Buffer.from("<script>alert(1)</script>", "utf8"),
              ])
            : Buffer.from("<script>alert(1)</script>", "utf8"),
        documentType: "OTHER",
      });
      const res = await getDocumentFileRoute(
        new Request(`http://localhost/api/entities/${entityA.id}/documents/${badDoc.id}/file`, {
          headers: { cookie: cookieA },
        }),
        { params: Promise.resolve({ id: entityA.id, documentId: badDoc.id }) },
      );
      expect(res.status).toBe(415);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("content-disposition")).toBeNull();
    }
  });
});

describe("Periode Akuntansi Creation API (Postgres Integration)", () => {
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

  it("creates a non-overlapping Periode Akuntansi, returns exact YYYY-MM-DD dates, and records Jejak Audit", async () => {
    const sid = randomUUID();
    const sidOther = randomUUID();
    const [entity] = await listEntities(`demo:${sid}`);
    await listEntities(`demo:${sidOther}`);
    const cookie = await sandboxCookieHeader(sid);
    const cookieOther = await sandboxCookieHeader(sidOther);

    // Create Januari 2027 after seeded Desember 2026
    const createRes = await postPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Januari 2027",
          startDate: "2027-01-01",
          endDate: "2027-01-31",
        }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      period: { id: string; label: string; startDate: string; endDate: string; status: string };
    };
    expect(createdJson.period.label).toBe("Januari 2027");
    expect(createdJson.period.startDate).toBe("2027-01-01");
    expect(createdJson.period.endDate).toBe("2027-01-31");
    expect(createdJson.period.status).toBe("TERBUKA");

    // GET periods returns latest first with exact YYYY-MM-DD strings
    const listRes = await getPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      periods: Array<{ label: string; startDate: string; endDate: string }>;
    };
    expect(listJson.periods.map((p) => p.label)).toEqual([
      "Januari 2027",
      "Desember 2026",
    ]);
    expect(listJson.periods[1].startDate).toBe("2026-12-01");
    expect(listJson.periods[1].endDate).toBe("2026-12-31");

    // Overlapping date ranges -> 409
    const overlapRes = await postPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Overlap Des-Jan",
          startDate: "2026-12-15",
          endDate: "2027-01-05",
        }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(overlapRes.status).toBe(409);

    // Invalid date bounds (endDate < startDate) -> 400
    const badBoundsRes = await postPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Terbalik",
          startDate: "2027-02-28",
          endDate: "2027-02-01",
        }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(badBoundsRes.status).toBe(400);

    // Impossible calendar date -> 400
    const badDateRes = await postPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Februari Tidak Valid",
          startDate: "2027-02-01",
          endDate: "2027-02-30",
        }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(badDateRes.status).toBe(400);

    // Cross owner_scope -> 404
    const crossScopeRes = await postPeriodsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/periods`, {
        method: "POST",
        headers: { cookie: cookieOther, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: "Maret 2027",
          startDate: "2027-03-01",
          endDate: "2027-03-31",
        }),
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(crossScopeRes.status).toBe(404);

    // Recorded in Jejak Audit
    const auditRes = await getAuditLogsRoute(
      new Request(`http://localhost/api/entities/${entity.id}/audit-logs`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ id: entity.id }) },
    );
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as {
      logs: Array<{ action: string; targetType: string; targetId: string | null }>;
    };
    const entry = auditJson.logs.find(
      (log) =>
        log.action === "CREATE_ACCOUNTING_PERIOD" &&
        log.targetId === createdJson.period.id,
    );
    expect(entry).toBeDefined();
    expect(entry?.targetType).toBe("ACCOUNTING_PERIOD");
  });
});

describe("Custom Daftar Akun Creation API (Postgres Integration)", () => {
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

  it("adds custom SAK EMKM accounts, rejects duplicates/invalid codes/categories, logs Jejak Audit, and allows immediate journal use", async () => {
    const sid = randomUUID();
    const sidOther = randomUUID();
    const [entityA] = await listEntities(`demo:${sid}`);
    const [entityB] = await listEntities(`demo:${sidOther}`);
    const cookieA = await sandboxCookieHeader(sid);
    const cookieB = await sandboxCookieHeader(sidOther);

    // Create custom account 5285 in entityA
    const createRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "5285",
          name: "Beban Kemasan Ramah Lingkungan",
          category: "BEBAN",
          normalBalance: "DEBIT",
          isCashOrBank: false,
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      account: {
        id: string;
        code: string;
        name: string;
        category: string;
        normalBalance: string;
        isCashOrBank: boolean;
        isActive: boolean;
      };
    };
    expect(createdJson.account).toMatchObject({
      code: "5285",
      name: "Beban Kemasan Ramah Lingkungan",
      category: "BEBAN",
      normalBalance: "DEBIT",
      isCashOrBank: false,
      isActive: true,
    });

    // Duplicate code within same Entitas -> 409
    const dupRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "5285",
          name: "Duplikat Akun",
          category: "BEBAN",
          normalBalance: "DEBIT",
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(dupRes.status).toBe(409);

    // Same code in a DIFFERENT Entitas -> 201 allowed
    const otherEntityRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityB.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieB, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "5285",
          name: "Beban Kemasan Entitas B",
          category: "BEBAN",
          normalBalance: "DEBIT",
        }),
      }),
      { params: Promise.resolve({ id: entityB.id }) },
    );
    expect(otherEntityRes.status).toBe(201);

    // Cross owner_scope -> 404
    const crossScopeRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieB, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "5286",
          name: "Tidak Boleh",
          category: "BEBAN",
          normalBalance: "DEBIT",
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(crossScopeRes.status).toBe(404);

    // Invalid code (not 4 digits) -> 400
    const badCodeRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "52A",
          name: "Kode Salah",
          category: "BEBAN",
          normalBalance: "DEBIT",
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(badCodeRes.status).toBe(400);

    // Invalid category -> 400
    const badCategoryRes = await postAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        method: "POST",
        headers: { cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({
          code: "5299",
          name: "Kategori Salah",
          category: "UNKNOWN",
          normalBalance: "DEBIT",
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(badCategoryRes.status).toBe(400);

    // Immediately listed in GET accounts & usable in Draf Jurnal
    const listRes = await getAccountsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/accounts`, {
        headers: { cookie: cookieA },
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      accounts: Array<{ id: string; code: string }>;
    };
    const cashAcc = listJson.accounts.find((a) => a.code === "1110");
    if (!cashAcc) {
      throw new Error("Akun 1110 Kas tidak ditemukan");
    }
    expect(listJson.accounts.some((a) => a.code === "5285")).toBe(true);

    const periodsRes = await getPeriodsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/periods`, {
        headers: { cookie: cookieA },
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    const periodsJson = (await periodsRes.json()) as {
      periods: Array<{ id: string }>;
    };

    const journalRes = await postJournalRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/journals`, {
        method: "POST",
        headers: { cookie: cookieA, "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: periodsJson.periods[0].id,
          entryDate: "2026-12-20",
          description: "Pembelian kemasan ramah lingkungan",
          lines: [
            { accountId: createdJson.account.id, debit: 150000, credit: 0 },
            { accountId: cashAcc.id, debit: 0, credit: 150000 },
          ],
        }),
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    expect(journalRes.status).toBe(201);

    // Recorded in Jejak Audit
    const auditRes = await getAuditLogsRoute(
      new Request(`http://localhost/api/entities/${entityA.id}/audit-logs`, {
        headers: { cookie: cookieA },
      }),
      { params: Promise.resolve({ id: entityA.id }) },
    );
    const auditJson = (await auditRes.json()) as {
      logs: Array<{ action: string; targetType: string; targetId: string | null }>;
    };
    const auditRow = auditJson.logs.find(
      (log) =>
        log.action === "CREATE_ACCOUNT" &&
        log.targetId === createdJson.account.id,
    );
    expect(auditRow).toBeDefined();
    expect(auditRow?.targetType).toBe("CHART_OF_ACCOUNT");
  });
});
