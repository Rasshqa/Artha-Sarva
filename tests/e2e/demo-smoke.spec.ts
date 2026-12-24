import { expect, test } from "@playwright/test";

test.describe("Artha Sarva Instant Demo Mode & App Shell Smoke Test", () => {
  test("loads Instant Demo Mode without login, switches Entitas, creates Entitas, navigates 6 views, and resets demo data", async ({
    page,
  }) => {
    await page.goto("/");

    // 1. Instant Demo Mode banner & two seeded Entitas without login wall
    await expect(page.getByTestId("synthetic-data-banner")).toBeVisible();
    await expect(page.getByTestId("synthetic-data-banner")).toContainText(
      "Mode Demo Instan",
    );
    await expect(page.getByTestId("synthetic-data-banner")).toContainText(
      "100% sintetis/fiktif",
    );

    const switcher = page.getByTestId("entity-switcher");
    await expect(switcher).toBeVisible();
    const options = await switcher.locator("option").allTextContents();
    expect(options).toHaveLength(2);
    expect(options[0]).toContain("Warung Kopi Nusantara");
    expect(options[1]).toContain("CV Dagang Sejahtera Mandiri");

    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Warung Kopi Nusantara",
    );
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText(
      "Non-PKP",
    );
    await expect(page.getByTestId("active-period-label")).toHaveText(
      "Desember 2026",
    );

    // 2. Navigate to Jurnal & Buku Besar and verify Non-PKP Daftar Akun (no PPN accounts)
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
    await expect(page.getByTestId("coa-table")).toContainText("Kas Kecil");
    await expect(page.getByTestId("coa-table")).not.toContainText("PPN Masukan");

    // 3. Switch Entitas to PKP and verify context updates without mixing data
    const pkpOptionValue = await switcher
      .locator("option", { hasText: "CV Dagang Sejahtera Mandiri" })
      .getAttribute("value");
    await switcher.selectOption(pkpOptionValue!);

    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText("PKP");
    await expect(page.getByTestId("coa-table")).toContainText("PPN Masukan");
    await expect(page.getByTestId("coa-table")).toContainText("PPN Keluaran");

    // Verify other 4 views render cleanly with PKP context
    await page.getByRole("link", { name: "Dokumen & Agen" }).click();
    await expect(
      page.getByRole("heading", { name: "Dokumen Sumber & Agen Pembukuan" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Rekonsiliasi & Anomali" }).click();
    await expect(
      page.getByRole("heading", { name: "Rekonsiliasi & Anomali" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Gerbang Persetujuan" }).click();
    await expect(
      page.getByRole("heading", { name: "Gerbang Persetujuan" }),
    ).toBeVisible();

    await page.getByRole("link", { name: /Laporan & Pajak/ }).click();
    await expect(page.getByTestId("tax-regime-summary")).toContainText(
      "Rezim PKP",
    );

    // 4. Create a new Entitas and verify it becomes selectable & active immediately
    await page.getByTestId("open-create-entity-button").click();
    await page.getByTestId("entity-name-input").fill("Warung Bakso E2E (Demo)");
    await page.getByTestId("entity-tax-status-select").selectOption("NON_PKP");
    await page.getByTestId("submit-create-entity").click();

    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Warung Bakso E2E (Demo)",
    );
    await expect(switcher.locator("option")).toHaveCount(3);
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText(
      "Non-PKP",
    );

    // 5. Reset Data Demo restores the clean 2-Entitas seeded state
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
    );
    await expect(switcher.locator("option")).toHaveCount(2);
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText(
      "Non-PKP",
    );
  });

  test("renders responsive mobile navigation drawer cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.getByTestId("synthetic-data-banner")).toBeVisible();
    await page.getByTestId("mobile-menu-button").click();
    await expect(page.getByRole("link", { name: "Gerbang Persetujuan" })).toBeVisible();
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
  });
});
