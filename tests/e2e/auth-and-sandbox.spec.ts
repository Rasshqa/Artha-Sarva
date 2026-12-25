import { expect, test } from "@playwright/test";

test.describe("Dual-Mode Auth & Isolated Sesi Sandbox E2E", () => {
  test("Landing entry page links to /dashboard sandbox, /masuk, and /daftar without workspace chrome", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("landing-sandbox-cta")).toBeVisible();
    await expect(page.getByTestId("landing-login-cta")).toBeVisible();
    await expect(page.getByTestId("landing-register-cta")).toBeVisible();
    await expect(page.getByTestId("entity-switcher")).toHaveCount(0);
  });

  test("Two concurrent browser contexts on /dashboard receive isolated Sesi Sandbox sessions", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const contextA = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const contextB = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();

      // Both visitors enter /dashboard directly without login
      await Promise.all([
        pageA.goto("/dashboard", { waitUntil: "networkidle" }),
        pageB.goto("/dashboard", { waitUntil: "networkidle" }),
      ]);

      await expect(pageA.getByTestId("active-entity-heading")).toContainText(
        "Warung Kopi Nusantara",
      );
      await expect(pageB.getByTestId("active-entity-heading")).toContainText(
        "Warung Kopi Nusantara",
      );

      // Context A creates a custom Entitas
      await pageA.getByTestId("open-create-entity-button").click();
      await pageA
        .getByTestId("entity-name-input")
        .fill("Warung Isolasi Judge A");
      await pageA.getByTestId("submit-create-entity").click();
      await expect(pageA.getByTestId("active-entity-heading")).toContainText(
        "Warung Isolasi Judge A",
        { timeout: 15_000 },
      );

      // Context B creates its own custom Entitas and must NOT see A's Entitas
      await pageB.reload({ waitUntil: "networkidle" });
      const optionsB = await pageB
        .getByTestId("entity-switcher")
        .locator("option")
        .allTextContents();
      expect(optionsB).toHaveLength(2);
      expect(optionsB.some((t) => t.includes("Warung Isolasi Judge A"))).toBe(
        false,
      );

      await pageB.getByTestId("open-create-entity-button").click();
      await pageB
        .getByTestId("entity-name-input")
        .fill("CV Isolasi Judge B");
      await pageB.getByTestId("submit-create-entity").click();
      await expect(pageB.getByTestId("active-entity-heading")).toContainText(
        "CV Isolasi Judge B",
        { timeout: 15_000 },
      );

      // Context A triggers Reset Data Demo — Context B's Entitas must remain untouched
      await pageA.getByTestId("reset-demo-button").click();
      await expect(pageA.getByTestId("workspace-notice")).toContainText(
        "Data demo berhasil dipulihkan",
      );
      await expect(
        pageA.getByTestId("entity-switcher").locator("option"),
      ).toHaveCount(2);

      await pageB.reload({ waitUntil: "networkidle" });
      const optionsBAfter = await pageB
        .getByTestId("entity-switcher")
        .locator("option")
        .allTextContents();
      expect(optionsBAfter.some((t) => t.includes("CV Isolasi Judge B"))).toBe(
        true,
      );
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test("User registers at /daftar, creates persistent Entitas with optional sample data, records real actor in Jejak Audit, signs out, and signs back in at /masuk", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const uniqueEmail = `siti.${Date.now()}@umkm-contoh.id`;

    // 1. Register at /daftar
    await page.goto("/daftar", { waitUntil: "networkidle" });
    await page.getByTestId("register-fullname-input").fill("Siti Rahmawati");
    await page.getByTestId("register-role-select").selectOption("PEMILIK_UMKM");
    await page.getByTestId("register-email-input").fill(uniqueEmail);
    await page.getByTestId("register-password-input").fill("PasswordKuat123!");
    await page.getByTestId("register-submit-button").click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByTestId("account-actor-badge")).toContainText(
      "Siti Rahmawati (Pemilik UMKM)",
    );
    await expect(page.getByTestId("reset-demo-button")).toHaveCount(0);
    await expect(page.getByTestId("empty-entities-state")).toBeVisible();

    // 2. Create first persistent Entitas with optional synthetic sample data
    await expect(async () => {
      if (!(await page.getByTestId("entity-name-input").isVisible())) {
        await page.getByTestId("empty-create-entity-button").click();
      }
      await expect(page.getByTestId("entity-name-input")).toBeVisible({
        timeout: 1_500,
      });
    }).toPass({ timeout: 15_000 });
    await page.getByTestId("entity-name-input").fill("Toko Batik Siti");
    await page.getByTestId("entity-business-type-input").fill("Retail Batik");
    await page.getByTestId("entity-seed-sample-checkbox").check();
    await page.getByTestId("submit-create-entity").click();

    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Toko Batik Siti",
      { timeout: 30_000 },
    );

    // 3. Create manual draft journal -> submit -> approve -> check actor in Jejak Audit
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await page.getByTestId("new-draft-journal-button").click();
    await expect(page.getByTestId("draft-journal-form")).toBeVisible();
    await page.locator("#draft-entry-date").fill("2026-12-15");
    await page.locator("#draft-description").fill("Modal awal tunai Siti");
    await page.locator("#draft-line-debit-0").fill("1000000");
    await page.locator("#draft-line-acc-1").selectOption({ index: 1 });
    await page.locator("#draft-line-credit-1").fill("1000000");
    await page.getByTestId("save-draft-journal-button").click();

    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Draf Jurnal berhasil dibuat",
      { timeout: 15_000 },
    );
    await page.getByTestId("submit-draft-approval-button").first().click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "berhasil diajukan ke Gerbang Persetujuan",
      { timeout: 15_000 },
    );

    await page.getByRole("link", { name: /Gerbang Persetujuan/ }).first().click();
    await expect(page.getByTestId("approve-button").first()).toBeVisible({
      timeout: 20_000,
    });
    await page.getByTestId("approve-button").first().click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Jurnal Terposting berhasil dibukukan",
      { timeout: 15_000 },
    );

    // Verify real actor attribution in Gerbang Persetujuan history tab
    await page.getByTestId("approval-tab-history").click();
    await expect(page.getByTestId("approval-request-card").first()).toContainText(
      "Siti Rahmawati (Pemilik UMKM)",
      { timeout: 15_000 },
    );

    await page.getByRole("link", { name: /Laporan & Pajak/ }).click();
    await expect(page.getByTestId("audit-log-section")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("audit-log-row").first()).toBeVisible({
      timeout: 20_000,
    });
    const auditText = await page.getByTestId("audit-log-section").textContent();
    expect(auditText).toContain("Siti Rahmawati (Pemilik UMKM)");

    // 4. Sign out and sign back in at /masuk -> persistent Entitas remains
    await page.getByTestId("sign-out-button").click();
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

    await page.getByTestId("landing-login-cta").click();
    await expect(page).toHaveURL(/\/masuk/);
    await page.waitForLoadState("networkidle");
    await page.getByTestId("login-email-input").fill(uniqueEmail);
    await page.getByTestId("login-password-input").fill("PasswordKuat123!");
    await expect(async () => {
      if (new URL(page.url()).pathname === "/masuk") {
        await page.getByTestId("login-email-input").fill(uniqueEmail);
        await page.getByTestId("login-password-input").fill("PasswordKuat123!");
        await page.getByTestId("login-submit-button").click();
      }
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 5_000 });
    }).toPass({ timeout: 25_000 });
    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Toko Batik Siti",
    );
    await expect(page.getByTestId("account-actor-badge")).toContainText(
      "Siti Rahmawati (Pemilik UMKM)",
    );
  });
});
