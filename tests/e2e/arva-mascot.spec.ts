import { expect, type Page, test } from "@playwright/test";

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

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

test.describe("Arva 2D Avatar, Geometric Brand Logo & Expressive Motion (#18)", () => {
  test("Desktop (1440x900): Logo, $ medallion/coin, pointer tracking, click reaction, idle sleep, and real workspace transitions", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/dashboard", { waitUntil: "networkidle" });

    // Reset demo for deterministic baseline (allow extra time for cold dev compile)
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
      { timeout: 20_000 },
    );

    // 1. Brand logo renders geometric blue "A" ribbon SVG with no raster assets
    const desktopLogo = page.locator("header").getByTestId("artha-sarva-logo").first();
    await expect(desktopLogo).toBeVisible();
    await expect(desktopLogo.locator("svg")).toBeVisible();
    await expect(desktopLogo.locator("img, video")).toHaveCount(0);

    // 2. Arva renders pure code SVG, exposes data-arva-state="greeting", and uses $ (not A) on medallion
    const arvaTrigger = page.getByTestId("arva-companion-trigger");
    const arvaSvg = arvaTrigger.locator("svg[data-arva-state]");
    await expect(arvaSvg).toBeVisible();
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "greeting");
    await expect(arvaSvg).toHaveAttribute("data-arva-symbol", "$");
    await expect(arvaSvg.locator("img, video")).toHaveCount(0);
    await expect(arvaSvg.getByTestId("arva-medallion-symbol")).toHaveText("$");

    // 3. Moving the pointer updates Arva's pupil/head tracking transform
    const pupils = arvaSvg.getByTestId("arva-pupils");
    const beforeTransform = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    await page.mouse.move(120, 120, { steps: 6 });
    await page.waitForTimeout(350);
    const afterTransform = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    expect(afterTransform).not.toBe(beforeTransform);

    // 4. Clicking Arva triggers thanks reaction ($ coin!) + dismissible coaching bubble
    await arvaTrigger.click();
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "thanks");
    await expect(arvaSvg.getByTestId("arva-coin-symbol")).toHaveText("$");
    const bubble = page.getByTestId("arva-coaching-bubble");
    await expect(bubble).toBeVisible();
    await assertNoHorizontalOverflow(page, "Desktop / with Arva bubble");

    await page.keyboard.press("Escape");
    await expect(bubble).toBeHidden();

    // Open again and dismiss via button
    await arvaTrigger.click();
    await expect(bubble).toBeVisible();
    await page.getByTestId("arva-coaching-dismiss").click();
    await expect(bubble).toBeHidden();

    // 5. Real workspace state transitions
    // 5a. Balanced Laporan Keuangan -> report_success
    await page.goto("/laporan-pajak", { waitUntil: "networkidle" });
    await expect(page.getByTestId("neraca-balance-badge")).toContainText(
      "Seimbang",
      { timeout: 20_000 },
    );
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "report_success", {
      timeout: 15_000,
    });

    // 5b. Load Sample Kit -> open anomalies (0 pending approvals) -> alert
    await page.goto("/dokumen-agen", { waitUntil: "networkidle" });
    await page.getByTestId("sample-kit-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Sample Kit dimuat",
      { timeout: 30_000 },
    );
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "alert", {
      timeout: 15_000,
    });

    // 5c. Run Agen Pembukuan -> pending Gerbang Persetujuan -> validating
    await page.getByTestId("run-agent-workflow-button").click();
    await expect(page.getByTestId("agent-approval-pause")).toBeVisible({
      timeout: 60_000,
    });
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "validating", {
      timeout: 15_000,
    });

    // 5d. Approve request -> thanks reaction with coaching bubble
    await page.goto("/gerbang-persetujuan", { waitUntil: "networkidle" });
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "validating");
    await page.getByTestId("approve-button").first().click();
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "thanks", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("arva-coaching-bubble")).toBeVisible();

    await assertNoHorizontalOverflow(page, "Desktop /gerbang-persetujuan");

    // Reset demo cleanly
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
      { timeout: 20_000 },
    );
  });

  test("Desktop: Idle sleep after 45s inactivity transitions to sleeping (Istirahat Dulu) and wakes on interaction", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.clock.install();
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    const arvaTrigger = page.getByTestId("arva-companion-trigger");
    const arvaSvg = arvaTrigger.locator("svg[data-arva-state]");
    await expect(arvaSvg).toBeVisible();

    // Confirm hydration with a quick coaching bubble open + close, then clear reaction & fast-forward past 45s
    await arvaTrigger.click();
    await expect(page.getByTestId("arva-coaching-bubble")).toBeVisible();
    await page.getByTestId("arva-coaching-dismiss").click();
    await expect(page.getByTestId("arva-coaching-bubble")).toBeHidden();

    // Wait out the 4.2s click reaction and then >45s inactivity so idle sleep triggers cleanly
    await page.clock.runFor(52_000);
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "sleeping");
    await expect(page.getByTestId("arva-state-label")).toHaveText("Istirahat Dulu");

    // User pointer activity wakes Arva back up
    await page.mouse.move(400, 300);
    await expect(arvaSvg).not.toHaveAttribute("data-arva-state", "sleeping");
  });

  test("Desktop: prefers-reduced-motion halts pointer tracking while keeping pose visible", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    const arvaSvg = page.getByTestId("arva-companion-trigger").locator("svg[data-arva-state]");
    await expect(arvaSvg).toBeVisible();
    await expect(arvaSvg).toHaveAttribute("data-arva-reduced-motion", "true");

    const pupils = arvaSvg.getByTestId("arva-pupils");
    const before = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    await page.mouse.move(100, 100, { steps: 5 });
    await page.waitForTimeout(250);
    const after = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    expect(after).toBe(before);
  });

  test("Mobile (390x844): Zero overflow, compact logo, and Arva never obscures bottom nav or upload FAB", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    const mobileHeader = page.getByTestId("mobile-header");
    await expect(mobileHeader.getByTestId("artha-sarva-logo")).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile /");

    const arvaTrigger = page.getByTestId("arva-companion-trigger");
    const bottomNav = page.getByTestId("mobile-bottom-nav");
    const uploadFab = page.getByTestId("mobile-upload-fab");

    await expect(arvaTrigger).toBeVisible();
    await expect(bottomNav).toBeVisible();
    await expect(uploadFab).toBeVisible();

    const arvaBox = await arvaTrigger.boundingBox();
    const navBox = await bottomNav.boundingBox();
    const fabBox = await uploadFab.boundingBox();

    expect(arvaBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(fabBox).not.toBeNull();

    if (arvaBox && navBox && fabBox) {
      expect(rectsOverlap(arvaBox, navBox)).toBe(false);
      expect(rectsOverlap(arvaBox, fabBox)).toBe(false);
    }

    // Open coaching bubble on mobile and verify zero horizontal overflow
    await arvaTrigger.click();
    const bubble = page.getByTestId("arva-coaching-bubble");
    await expect(bubble).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile / with Arva bubble");
    await page.getByTestId("arva-coaching-dismiss").click();
    await expect(bubble).toBeHidden();

    // Check /jurnal-buku-besar FAB clearance too
    await page.goto("/jurnal-buku-besar", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "Mobile /jurnal-buku-besar");
    const draftFab = page.getByTestId("mobile-new-draft-fab");
    if (await draftFab.isVisible()) {
      const arvaBoxLedger = await arvaTrigger.boundingBox();
      const draftFabBox = await draftFab.boundingBox();
      if (arvaBoxLedger && draftFabBox) {
        expect(rectsOverlap(arvaBoxLedger, draftFabBox)).toBe(false);
      }
    }
  });
});
