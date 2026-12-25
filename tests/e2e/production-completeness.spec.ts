import { expect, type Page, test } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return (
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1
    );
  });
  expect(overflow).toBe(false);
}

test.describe("Production Accounting Completeness E2E (#21)", () => {
  test("Desktop: Dokumen Sumber preview modal, Periode Akuntansi creation, Custom Daftar Akun, and Jejak Audit", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Warung Kopi Nusantara",
    );

    // 1. Upload PNG Dokumen Sumber & open inline preview from Dokumen & Agen
    await page.goto("/dokumen-agen", { waitUntil: "networkidle" });
    await page.getByTestId("document-file-input").setInputFiles({
      name: "nota-kopi-preview.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await page.getByRole("main").getByRole("button", { name: "Unggah Dokumen" }).click();
    await expect(page.getByText("nota-kopi-preview.png")).toBeVisible({
      timeout: 15_000,
    });

    const docRow = page
      .getByTestId("document-row")
      .filter({ hasText: "nota-kopi-preview.png" })
      .first();
    await docRow.getByTestId("document-expand-toggle").click();
    const previewFileResPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/documents/") &&
        res.url().endsWith("/file") &&
        res.request().method() === "GET",
      { timeout: 30_000 },
    );
    await docRow.getByTestId("preview-document-button").click();

    const previewFileRes = await previewFileResPromise;
    expect(previewFileRes.status()).toBe(200);
    expect(previewFileRes.headers()["content-type"]).toBe("image/png");
    expect(previewFileRes.headers()["x-content-type-options"]).toBe("nosniff");
    expect(previewFileRes.headers()["content-disposition"]).toContain("inline;");

    const previewModal = page.getByTestId("document-preview-modal");
    await expect(previewModal).toBeVisible();
    const previewImg = previewModal.getByTestId("document-preview-image");
    await expect(previewImg).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(
        () =>
          previewImg.evaluate(
            (img) =>
              img instanceof HTMLImageElement &&
              img.complete &&
              img.naturalWidth > 0,
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
    await previewModal.getByRole("button", { name: "Tutup Pratinjau" }).click();
    await expect(previewModal).toBeHidden();

    // 2. Submit to Gerbang Persetujuan & open side-by-side preview there
    const submitDraftResPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/draft-journal") &&
        res.request().method() === "POST",
      { timeout: 30_000 },
    );
    await docRow
      .getByRole("button", { name: "Ajukan ke Gerbang Persetujuan" })
      .click();
    const submitDraftRes = await submitDraftResPromise;
    expect(submitDraftRes.status()).toBe(201);

    await page.goto("/gerbang-persetujuan", { waitUntil: "networkidle" });
    const approvalCard = page
      .getByTestId("approval-request-card")
      .filter({ hasText: "nota-kopi-preview.png" })
      .first();
    await expect(approvalCard).toBeVisible({ timeout: 15_000 });
    await approvalCard.getByTestId("approval-preview-document-button").click();

    await expect(previewModal).toBeVisible();
    await expect(previewModal.getByTestId("document-preview-image")).toBeVisible();
    await expect(
      previewModal.getByTestId("document-preview-journal-lines"),
    ).toBeVisible();
    await previewModal.getByRole("button", { name: "Tutup Pratinjau" }).click();
    await expect(previewModal).toBeHidden();

    // 3. Create new Periode Akuntansi & reject overlapping range
    await page.goto("/jurnal-buku-besar", { waitUntil: "networkidle" });
    await page.getByTestId("new-period-button").click();
    const periodSheet = page.getByTestId("create-period-sheet");
    await expect(periodSheet).toBeVisible();
    await expect(periodSheet.locator("#new-period-label")).toHaveValue(
      "Januari 2027",
    );
    await periodSheet.getByTestId("submit-new-period-button").click();
    await expect(periodSheet).toBeHidden({ timeout: 15_000 });

    await expect(page.getByTestId("period-status-badge")).toContainText(
      "Januari 2027",
    );
    await expect(page.getByTestId("ledger-period-switcher")).toBeVisible();

    // Overlap rejection
    await page.getByTestId("new-period-button").click();
    await expect(periodSheet).toBeVisible();
    await periodSheet.locator("#new-period-label").fill("Periode Tumpang Tindih");
    await periodSheet.locator("#new-period-start").fill("2026-12-15");
    await periodSheet.locator("#new-period-end").fill("2027-01-05");
    await periodSheet.getByTestId("submit-new-period-button").click();
    await expect(periodSheet.getByTestId("create-period-error")).toContainText(
      /bertumpuk/i,
    );
    await periodSheet.getByRole("button", { name: "Batal" }).click();

    // 4. Create custom Daftar Akun & reject duplicate
    await page.getByTestId("new-account-button").click();
    const accountSheet = page.getByTestId("create-account-sheet");
    await expect(accountSheet).toBeVisible();
    await accountSheet.locator("#new-account-code").fill("5285");
    await accountSheet.locator("#new-account-name").fill("Beban Kemasan Khusus");
    await accountSheet.getByTestId("submit-new-account-button").click();
    await expect(accountSheet).toBeHidden({ timeout: 15_000 });

    await expect(page.getByTestId("coa-table")).toContainText("5285");
    await expect(page.getByTestId("coa-table")).toContainText(
      "Beban Kemasan Khusus",
    );

    // Duplicate code rejection
    await page.getByTestId("new-account-button").click();
    await accountSheet.locator("#new-account-code").fill("5285");
    await accountSheet.locator("#new-account-name").fill("Duplikat Kemasan");
    await accountSheet.getByTestId("submit-new-account-button").click();
    await expect(accountSheet.getByTestId("create-account-error")).toContainText(
      /sudah digunakan/i,
    );
    await accountSheet.getByRole("button", { name: "Batal" }).click();

    // Immediately selectable in Draf Jurnal modal
    await page.getByTestId("new-draft-journal-button").click();
    const draftForm = page.getByTestId("draft-journal-form");
    await expect(draftForm).toBeVisible();
    await expect(draftForm.locator("#draft-line-acc-0")).toContainText(
      "5285 - Beban Kemasan Khusus",
    );
    await draftForm.getByRole("button", { name: "Batal" }).click();

    // 5. Verify Jejak Audit records both creations (always visible on desktop)
    await page.goto("/laporan-pajak", { waitUntil: "networkidle" });
    await expect(
      page
        .getByTestId("audit-log-row")
        .filter({ hasText: "CREATE_ACCOUNTING_PERIOD" })
        .first(),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      page
        .getByTestId("audit-log-row")
        .filter({ hasText: "CREATE_ACCOUNT" })
        .first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("Mobile (390x844): sheets and preview modal stay overflow-free with >= 48px touch targets", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/jurnal-buku-besar", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page);

    // Period creation bottom sheet
    await page.getByTestId("new-period-button").click();
    const periodSheet = page.getByTestId("create-period-sheet");
    await expect(periodSheet).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await expect
      .poll(async () => {
        const box = await periodSheet
          .getByTestId("submit-new-period-button")
          .boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThanOrEqual(48);
    await periodSheet.getByRole("button", { name: "Batal" }).click();

    // Custom Daftar Akun bottom sheet
    await page.getByRole("tab", { name: /Daftar Akun/i }).click();
    await page.getByTestId("new-account-button").click();
    const accountSheet = page.getByTestId("create-account-sheet");
    await expect(accountSheet).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await expect
      .poll(async () => {
        const box = await accountSheet
          .getByTestId("submit-new-account-button")
          .boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThanOrEqual(48);
    await accountSheet.getByRole("button", { name: "Batal" }).click();

    // Document preview bottom sheet on mobile
    await page.goto("/dokumen-agen", { waitUntil: "networkidle" });
    await page.getByTestId("document-file-input").setInputFiles({
      name: "nota-mobile.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await page.getByRole("main").getByRole("button", { name: "Unggah Dokumen" }).click();
    await expect(page.getByText("nota-mobile.png")).toBeVisible({
      timeout: 15_000,
    });
    const docRow = page
      .getByTestId("document-row")
      .filter({ hasText: "nota-mobile.png" })
      .first();
    await docRow.getByTestId("document-expand-toggle").click();
    await docRow.getByTestId("preview-document-button").click();
    const previewModal = page.getByTestId("document-preview-modal");
    await expect(previewModal).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await expect
      .poll(async () => {
        const box = await previewModal
          .getByRole("button", { name: "Tutup Pratinjau" })
          .boundingBox();
        return box?.height ?? 0;
      })
      .toBeGreaterThanOrEqual(48);
  });
});
