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

test.describe("Interactive Animated Landing Page (/) & Expressive Motion (#20)", () => {
  test("Desktop (1440x900): Interactive Arva hero, 4-stage pipeline showcase, dual CTAs into Sesi Sandbox, and zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    // Brand logo (geometric blue A ribbon) & zero workspace chrome on /
    await expect(page.locator("header").getByTestId("artha-sarva-logo")).toBeVisible();
    await expect(page.getByTestId("entity-switcher")).toHaveCount(0);

    // Interactive Arva hero tracks pointer & keeps $ medallion
    const arvaHeroTrigger = page.getByTestId("landing-arva-hero-trigger");
    const arvaSvg = arvaHeroTrigger.locator("svg[data-arva-state]");
    await expect(arvaSvg).toBeVisible();
    await expect(arvaSvg).toHaveAttribute("data-arva-symbol", "$");
    await expect(arvaSvg.getByTestId("arva-medallion-symbol")).toHaveText("$");

    const pupils = arvaSvg.getByTestId("arva-pupils");
    const beforeTransform = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    await expect(async () => {
      await page.mouse.move(120, 120, { steps: 6 });
      await page.waitForTimeout(250);
      const afterTransform = await pupils.evaluate(
        (el) => window.getComputedStyle(el).transform,
      );
      expect(afterTransform).not.toBe(beforeTransform);
    }).toPass({ timeout: 10_000 });

    // Interactive 4-stage pipeline showcase updates detail panel & Arva expression
    const showcase = page.getByTestId("landing-pipeline-showcase");
    await expect(showcase).toBeVisible();
    await page.getByTestId("landing-stage-agen").click();
    await expect(page.getByTestId("landing-stage-detail")).toContainText("13 tool otonom");
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "analyzing");

    await page.getByTestId("landing-stage-hitl").click();
    await expect(page.getByTestId("landing-stage-detail")).toContainText(
      "Gerbang Persetujuan",
    );
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "validating");

    await page.getByTestId("landing-stage-laporan").click();
    await expect(page.getByTestId("landing-stage-detail")).toContainText(
      "Ringkasan Pajak",
    );
    await expect(arvaSvg).toHaveAttribute("data-arva-state", "report_success");

    // Zero horizontal overflow on Desktop landing page
    await assertNoHorizontalOverflow(page, "Desktop Landing /");

    // Dual CTAs present & clicking Sandbox CTA enters isolated Sesi Sandbox (/dashboard)
    await expect(page.getByTestId("landing-login-cta")).toBeVisible();
    await expect(page.getByTestId("landing-register-cta")).toBeVisible();
    await page.getByTestId("landing-sandbox-cta").click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
    await expect(page.getByTestId("active-entity-heading")).toBeVisible({
      timeout: 20_000,
    });
  });

  test("Mobile (390x844): Landing page preserves Light Mode readability, dual CTAs, and zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });

    await expect(page.getByTestId("landing-sandbox-cta")).toBeVisible();
    await expect(page.getByTestId("landing-login-cta")).toBeVisible();
    await expect(page.getByTestId("landing-register-cta")).toBeVisible();
    await expect(page.getByTestId("landing-pipeline-showcase")).toBeVisible();

    await assertNoHorizontalOverflow(page, "Mobile Landing /");
  });

  test("Reduced motion: honors prefers-reduced-motion on / and stops pointer tracking cleanly", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const arvaSvg = page
      .getByTestId("landing-arva-hero-trigger")
      .locator("svg[data-arva-state]");
    await expect(arvaSvg).toBeVisible();
    await expect(arvaSvg).toHaveAttribute("data-arva-reduced-motion", "true");

    const pupils = arvaSvg.getByTestId("arva-pupils");
    const before = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    await page.mouse.move(100, 120, { steps: 5 });
    await page.waitForTimeout(200);
    const after = await pupils.evaluate(
      (el) => window.getComputedStyle(el).transform,
    );
    expect(after).toBe(before);
    await assertNoHorizontalOverflow(page, "Desktop Landing / (reduced motion)");
  });

  test("Workspace motion: Dokumen & Agen renders animated pipeline with amber HITL pulse, and approving triggers TERPOSTING stamp + Arva thanks reaction", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dokumen-agen", { waitUntil: "networkidle" });

    await page.getByTestId("sample-kit-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Sample Kit dimuat",
      { timeout: 30_000 },
    );

    await page.getByTestId("run-agent-workflow-button").click();
    await expect(page.getByTestId("agent-pipeline-visualizer")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("agent-pipeline-hitl-pulse")).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByTestId("agent-approval-pause")).toBeVisible();

    await page.goto("/gerbang-persetujuan", { waitUntil: "networkidle" });
    await expect(page.getByTestId("approve-button").first()).toBeVisible({
      timeout: 20_000,
    });
    await page.getByTestId("approve-button").first().click();

    await expect(page.getByTestId("posting-celebration-stamp")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId("posting-celebration-stamp")).toContainText(
      "TERPOSTING",
    );
    await expect(
      page.getByTestId("arva-companion-trigger").locator("svg[data-arva-state]"),
    ).toHaveAttribute("data-arva-state", "thanks", { timeout: 10_000 });
  });
});
