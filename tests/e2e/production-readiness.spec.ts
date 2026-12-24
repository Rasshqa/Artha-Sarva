import { expect, type Page, test } from "@playwright/test";

const ALL_ROUTES = [
  "/",
  "/masuk",
  "/daftar",
  "/dashboard",
  "/dokumen-agen",
  "/jurnal-buku-besar",
  "/rekonsiliasi-anomali",
  "/gerbang-persetujuan",
  "/laporan-pajak",
] as const;

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    dims.scrollWidth,
    `Horizontal overflow on ${label}: scrollWidth=${dims.scrollWidth} > innerWidth=${dims.innerWidth}`,
  ).toBeLessThanOrEqual(dims.innerWidth);
}

test.describe("Production Deployment Readiness (#24)", () => {
  test("/api/health returns healthy DB, migration metadata, AI mode, and security headers", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");

    const body = (await res.json()) as {
      status: string;
      timestamp: string;
      database: { status: string; latencyMs: number; latestMigration: string | null };
      ai: { mode: string };
    };
    expect(body.status).toBe("ok");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(body.database.status).toBe("up");
    expect(body.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(body.database.latestMigration).toBeTruthy();
    expect(["STUB", "LIVE"]).toContain(body.ai.mode);
  });

  test("Desktop (1440x900): zero horizontal overflow and zero uncaught errors on all routes", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const route of ALL_ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page, `Desktop ${route}`);
    }
    expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join("; ")}`).toEqual(
      [],
    );
  });

  test("Mobile (390x844): zero horizontal overflow and zero uncaught errors on all routes", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ALL_ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page, `Mobile ${route}`);
    }
    expect(pageErrors, `Uncaught pageerrors: ${pageErrors.join("; ")}`).toEqual(
      [],
    );
  });
});
