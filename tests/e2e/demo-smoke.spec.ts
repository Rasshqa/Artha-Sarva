import { expect, type Page, test } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const dims = await page.evaluate(() => {
    const offenders = Array.from(document.querySelectorAll<HTMLElement>("*"))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.right > window.innerWidth + 1;
      })
      .slice(0, 8)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        testId: el.getAttribute("data-testid"),
        ariaLabel: el.getAttribute("aria-label"),
        right: Math.round(el.getBoundingClientRect().right),
        scrollWidth: el.scrollWidth,
      }));
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      offenders,
    };
  });
  expect(
    dims.scrollWidth,
    `Horizontal overflow on ${label}: scrollWidth=${dims.scrollWidth} > innerWidth=${dims.innerWidth}; offenders=${JSON.stringify(dims.offenders)}`,
  ).toBeLessThanOrEqual(dims.innerWidth);
}

test.describe("Artha Sarva Classic Google Workspace M3 E2E (Desktop & Mobile)", () => {
  test("Desktop (1440x900): Demo Popover -> Tambah Entitas -> Upload Focus -> Sample Kit & OCR -> Agen Pembukuan -> Jurnal & CoA -> Rekonsiliasi -> Gerbang Persetujuan -> Laporan, Regulasi & Audit -> PKP -> Reset", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Load Dashboard, verify typography & synthetic-data popover (hydration-safe), and reset demo state
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByTestId("active-entity-heading")).toBeVisible();

    const bodyFontFamily = await page.evaluate(
      () => window.getComputedStyle(document.body).fontFamily,
    );
    expect(bodyFontFamily).toContain("Plus Jakarta Sans");

    const banner = page.getByTestId("synthetic-data-banner");
    const popover = page.getByTestId("synthetic-data-popover");
    await expect(banner).toBeVisible();
    await expect(async () => {
      if (!(await popover.isVisible())) {
        await banner.click();
      }
      await expect(popover).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(popover).toContainText("Mode Demo Instan");
    await expect(popover).toContainText("100% sintetis/fiktif");

    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
    );

    const switcher = page.getByTestId("entity-switcher");
    await expect(switcher).toBeVisible();
    const initialOptions = await switcher.locator("option").allTextContents();
    expect(initialOptions).toHaveLength(2);
    expect(initialOptions[0]).toContain("Warung Kopi Nusantara");
    expect(initialOptions[1]).toContain("CV Dagang Sejahtera Mandiri");

    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Warung Kopi Nusantara",
    );
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText(
      "Non-PKP",
    );
    await expect(page.getByTestId("active-period-label")).toHaveText(
      "Desember 2026",
    );
    await expect(page.getByTestId("dashboard-period-status")).toContainText(
      "Terbuka",
    );
    await expect(page.getByTestId("dashboard-cash-balance")).toBeVisible();
    await expect(page.getByTestId("dashboard-pending-approvals")).toHaveText(
      "0",
    );
    await expect(page.getByTestId("dashboard-open-anomalies")).toHaveText("0");
    await expect(page.getByTestId("dashboard-quick-actions")).toBeVisible();
    await expect(page.getByTestId("dashboard-account-count")).not.toHaveText(
      "0",
    );

    // 2. Create new Entitas via + Entitas Baru dialog and switch back
    await page.getByTestId("open-create-entity-button").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByTestId("entity-name-input")
      .fill("Toko Uji E2E (Demo)");
    await page
      .getByTestId("entity-business-type-input")
      .fill("Kedai & Retail UMKM");
    await page.getByTestId("submit-create-entity").click();

    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Toko Uji E2E (Demo)",
      { timeout: 15_000 },
    );
    await expect(switcher.locator("option")).toHaveCount(3);

    const warungOptionValue = await switcher
      .locator("option", { hasText: "Warung Kopi Nusantara" })
      .getAttribute("value");
    if (!warungOptionValue) {
      throw new Error("Expected Warung Kopi Nusantara option value");
    }
    await switcher.selectOption(warungOptionValue);
    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Warung Kopi Nusantara",
    );

    // 3. Left-rail + Unggah Dokumen CTA -> /dokumen-agen?focus=upload & focuses dropzone
    await page.getByTestId("sidebar-upload-cta").click();
    await expect(page).toHaveURL(/\/dokumen-agen\?focus=upload/, {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("heading", { name: "Dokumen Sumber & Agen Pembukuan" }),
    ).toBeVisible();
    await expect(page.getByTestId("document-dropzone")).toBeFocused();

    // 4. Load Sample Kit -> expand OCR details
    await page.getByTestId("sample-kit-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Sample Kit dimuat",
      { timeout: 30_000 },
    );

    const ocrDocRow = page
      .getByTestId("document-row")
      .filter({ hasText: "Pemasok:" })
      .first();
    await expect(ocrDocRow).toBeVisible();
    await ocrDocRow.getByTestId("document-expand-toggle").click();
    await expect(ocrDocRow).toContainText("Pemasok / Vendor");
    await expect(ocrDocRow).toContainText("Skor Keyakinan");

    // 5. Run Agen Pembukuan -> verify live trace & HITL pause
    await page.getByTestId("run-agent-workflow-button").click();
    await expect(page.getByTestId("agent-trace-panel")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("agent-approval-pause")).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByTestId("agent-run-status")).toContainText(
      "Menunggu Gerbang Persetujuan",
    );

    const traceStepsText = await page
      .getByTestId("agent-trace-step")
      .allTextContents();
    expect(traceStepsText.length).toBeGreaterThanOrEqual(5);
    expect(
      traceStepsText.some((t) => t.includes("create_draft_journal")),
    ).toBe(true);
    expect(
      traceStepsText.some((t) => t.includes("request_post_journals")),
    ).toBe(true);
    expect(traceStepsText.some((t) => t.includes("GERBANG HITL"))).toBe(true);

    // 6. Verify live Dashboard KPIs updated (> 0)
    await page.getByRole("link", { name: "Dashboard" }).click();
    const pendingText = await page
      .getByTestId("dashboard-pending-approvals")
      .textContent();
    expect(Number(pendingText?.trim() ?? "0")).toBeGreaterThanOrEqual(1);
    const anomalyText = await page
      .getByTestId("dashboard-open-anomalies")
      .textContent();
    expect(Number(anomalyText?.trim() ?? "0")).toBeGreaterThanOrEqual(1);

    // 7. Jurnal & Buku Besar -> unified ledger search, Daftar Akun filter, Draft dialog open/cancel
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("posted-ledger-section")).toBeVisible();
    await expect(
      page.getByTestId("posted-journal-card").first(),
    ).toBeVisible();

    const ledgerSearch = page.getByTestId("ledger-search-input");
    await ledgerSearch.fill("ZZZ_NONEXISTENT_QUERY_999");
    await expect(page.getByTestId("posted-ledger-section")).toContainText(
      "Tidak ditemukan Jurnal Terposting",
    );
    await ledgerSearch.fill("");
    await expect(
      page.getByTestId("posted-journal-card").first(),
    ).toBeVisible();

    const coaSection = page.getByTestId("coa-table");
    await expect(coaSection).toBeVisible();
    const asetFilterBtn = coaSection.getByRole("button", {
      name: "Aset",
      exact: true,
    });
    await asetFilterBtn.click();
    await expect(asetFilterBtn).toHaveAttribute("aria-pressed", "true");
    await coaSection.getByRole("button", { name: "Semua", exact: true }).click();

    await page.getByRole("tab", { name: /Draf Jurnal/ }).click();
    await expect(page.getByTestId("draft-journals-section")).toBeVisible();

    await page.getByTestId("new-draft-journal-button").click();
    await expect(page.getByTestId("draft-journal-form")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Batal" })
      .click();
    await expect(page.getByTestId("draft-journal-form")).toBeHidden();

    // 8. Rekonsiliasi & Anomali -> KPI counts, Mutasi Bank, Anomali cards
    await page.getByRole("link", { name: "Rekonsiliasi & Anomali" }).click();
    await expect(page.getByTestId("recon-matched-count")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("recon-mismatched-count")).toBeVisible();
    await expect(page.getByTestId("recon-unmatched-count")).toBeVisible();
    await expect(page.getByTestId("recon-anomaly-count")).toBeVisible();
    await expect(page.getByTestId("bank-mutations-section")).toBeVisible();
    await expect(page.getByTestId("anomaly-card").first()).toBeVisible({
      timeout: 20_000,
    });

    // 9. Gerbang Persetujuan -> approve, edit & approve (if available), reject with reason, inspect history
    await page.getByRole("link", { name: /Gerbang Persetujuan/ }).first().click();
    await expect(
      page.getByRole("heading", { name: "Gerbang Persetujuan" }),
    ).toBeVisible();
    await expect(page.getByTestId("approval-tab-pending")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    const approvalCards = page.getByTestId("approval-request-card");
    await expect(approvalCards.first()).toBeVisible({ timeout: 20_000 });
    expect(await approvalCards.count()).toBeGreaterThanOrEqual(2);

    await page.getByTestId("approve-button").first().click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Jurnal Terposting berhasil dibukukan",
      { timeout: 20_000 },
    );

    if ((await page.getByTestId("edit-approve-button").count()) >= 2) {
      await page.getByTestId("edit-approve-button").first().click();
      await page
        .getByPlaceholder(/Penyesuaian nominal/i)
        .fill("Penyesuaian deskripsi uji E2E");
      await page
        .getByRole("button", { name: /Simpan & Setujui Posting/i })
        .click();
      await expect(page.getByTestId("workspace-notice")).toContainText(
        "Jurnal Terposting berhasil dibukukan",
        { timeout: 20_000 },
      );
    }

    expect(
      await page.getByTestId("reject-approval-button").count(),
    ).toBeGreaterThanOrEqual(1);
    await page.getByTestId("reject-approval-button").first().click();
    await page
      .getByPlaceholder(/Klasifikasi akun beban/i)
      .fill("Ditolak dalam uji coba E2E untuk verifikasi Jejak Audit");
    await page.getByTestId("confirm-reject-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "ditolak",
      { timeout: 20_000 },
    );

    await page.getByTestId("approval-tab-history").click();
    await expect(page.getByTestId("approval-tab-history")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(approvalCards.first()).toBeVisible();

    // 10. Laporan & Pajak -> statements, citations, regulation chips, light-mode audit state diff, exports
    await page.getByRole("link", { name: /Laporan & Pajak/ }).click();
    await expect(page.getByTestId("income-statement-section")).toBeVisible();
    await expect(page.getByTestId("balance-sheet-section")).toBeVisible();
    await expect(page.getByTestId("neraca-balance-badge")).toContainText(
      "Seimbang",
      { timeout: 20_000 },
    );
    await expect(page.getByTestId("tax-summary-section")).toBeVisible();
    await expect(page.getByTestId("tax-citation-link").first()).toBeVisible({
      timeout: 20_000,
    });
    expect(await page.getByTestId("tax-citation-link").count()).toBeGreaterThan(
      0,
    );

    const regSection = page.getByTestId("regulation-search-section");
    await expect(regSection).toBeVisible();
    const regInput = page.getByTestId("regulation-search-input");
    await regInput.fill("PPN");
    await expect(regSection).toContainText("PPN");
    await regInput.fill("");

    const pp55Chip = page
      .getByTestId("regulation-category-chip")
      .filter({ hasText: "PP 55/2022" });
    await pp55Chip.click();
    await expect(pp55Chip).toHaveAttribute("aria-pressed", "true");
    await pp55Chip.click();
    await expect(pp55Chip).toHaveAttribute("aria-pressed", "false");

    await expect(page.getByTestId("audit-log-section")).toBeVisible();
    const firstAuditRow = page.getByTestId("audit-log-row").first();
    await expect(firstAuditRow).toBeVisible({ timeout: 20_000 });
    const auditRowsText = await page
      .getByTestId("audit-log-row")
      .allTextContents();
    expect(auditRowsText.length).toBeGreaterThan(0);
    expect(auditRowsText.some((t) => t.includes("Agen Pembukuan"))).toBe(true);

    await firstAuditRow.locator("summary", { hasText: "Lihat State" }).click();
    const beforePre = firstAuditRow.locator("pre").first();
    await expect(beforePre).toBeVisible();
    await expect(beforePre).toContainText("BEFORE:");
    const preBg = await beforePre.evaluate(
      (el) => window.getComputedStyle(el).backgroundColor,
    );
    expect(preBg).toBe("rgb(248, 249, 250)");

    await expect(page.getByTestId("export-pdf-financial")).toBeVisible();
    await expect(page.getByTestId("export-pdf-tax")).toBeVisible();
    await expect(page.getByTestId("export-csv-ledger")).toBeVisible();
    await expect(page.getByTestId("export-csv-income")).toBeVisible();
    await expect(page.getByTestId("export-csv-balance")).toBeVisible();
    await expect(page.getByTestId("export-csv-tax")).toBeVisible();

    // 11. Switch to PKP entity -> verify PPN summary, run Command Bar, verify PKP CoA
    const pkpOptionValue = await switcher
      .locator("option", { hasText: "CV Dagang Sejahtera Mandiri" })
      .getAttribute("value");
    if (!pkpOptionValue) {
      throw new Error("Expected CV Dagang Sejahtera Mandiri option value");
    }
    await switcher.selectOption(pkpOptionValue);
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText("PKP");
    await expect(page.getByTestId("tax-regime-summary")).toContainText(
      "Rezim PKP",
    );
    await expect(page.getByTestId("ppn-keluaran-value")).toBeVisible();
    await expect(page.getByTestId("ppn-masukan-value")).toBeVisible();

    await page.getByRole("link", { name: "Dokumen & Agen" }).click();
    await page
      .getByTestId("agent-command-input")
      .fill("Hitung pajak PPN masa Desember 2026 dan cari regulasi UU HPP.");
    await page.getByTestId("agent-command-submit").click();
    await expect(page.getByTestId("agent-trace-panel")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("agent-trace-step").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId("agent-run-status")).toContainText(
      "Selesai",
      { timeout: 30_000 },
    );

    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
    await expect(page.getByTestId("coa-table")).toContainText("PPN Masukan");
    await expect(page.getByTestId("coa-table")).toContainText("PPN Keluaran");

    // 12. Reset Data Demo restores the clean 2-Entitas seeded state
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
    );
    await expect(switcher.locator("option")).toHaveCount(2);
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText(
      "Non-PKP",
    );
  });

  test("Mobile (390x844): Compact Header -> Overflow Menu -> Entity Bottom Sheet -> 5-Tab Bottom Nav -> Doc/Agent Tabs -> Pembukuan Switcher -> Export Sheet -> Zero Horizontal Overflow", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Mobile Header, Demo Pill Popover, and Overflow Menu Reset
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await expect(page.getByTestId("active-entity-heading")).toBeVisible();
    await expect(page.getByTestId("mobile-header")).toBeVisible();
    await expect(page.getByTestId("mobile-bottom-nav")).toBeVisible();

    const demoPill = page.getByTestId("mobile-demo-pill");
    const popover = page.getByTestId("synthetic-data-popover");
    await expect(demoPill).toBeVisible();
    await expect(async () => {
      if (!(await popover.isVisible())) {
        await demoPill.click();
      }
      await expect(popover).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(popover).toContainText("Mode Demo Instan");
    await expect(popover).toContainText("100% sintetis/fiktif");
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await page.getByTestId("mobile-overflow-button").click();
    const overflowMenu = page.getByTestId("mobile-overflow-menu");
    await expect(overflowMenu).toBeVisible();
    await expect(overflowMenu).toContainText("Mode Demo Instan");
    await expect(overflowMenu).toContainText("100% sintetis/fiktif");
    await page.getByTestId("mobile-reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
    );
    await assertNoHorizontalOverflow(page, "Mobile Beranda (/)");

    // 2. Entity Switcher Bottom Sheet & Tambah Entitas Bottom Sheet
    await page.getByTestId("mobile-entity-switcher-trigger").click();
    const entitySheet = page.getByTestId("mobile-entity-sheet");
    await expect(entitySheet).toBeVisible();
    await entitySheet
      .getByRole("button", { name: /CV Dagang Sejahtera Mandiri/ })
      .click();
    await expect(entitySheet).toBeHidden();
    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "CV Dagang Sejahtera Mandiri",
    );

    await page.getByTestId("mobile-entity-switcher-trigger").click();
    await expect(entitySheet).toBeVisible();
    await page.getByTestId("mobile-open-create-entity-button").click();
    await expect(entitySheet).toBeHidden();
    await expect(page.getByTestId("entity-name-input")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("entity-name-input")).toBeHidden();

    await page.getByTestId("mobile-entity-switcher-trigger").click();
    await expect(entitySheet).toBeVisible();
    await entitySheet
      .getByRole("button", { name: /Warung Kopi Nusantara/ })
      .click();
    await expect(page.getByTestId("active-entity-heading")).toContainText(
      "Warung Kopi Nusantara",
    );

    // 3. 5-tab Bottom Nav: Dokumen & Agen tabs + Sample Kit
    await expect(page.getByTestId("mobile-nav-beranda")).toBeVisible();
    await expect(page.getByTestId("mobile-nav-dokumen")).toBeVisible();
    await expect(page.getByTestId("mobile-nav-persetujuan")).toBeVisible();
    await expect(page.getByTestId("mobile-nav-buku")).toBeVisible();
    await expect(page.getByTestId("mobile-nav-laporan")).toBeVisible();

    await page.getByTestId("mobile-nav-dokumen").click();
    await expect(page).toHaveURL(/\/dokumen-agen/, { timeout: 20_000 });
    await expect(page.getByTestId("mobile-doc-agent-tabs")).toBeVisible();
    await expect(page.getByTestId("mobile-tab-dokumen")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await assertNoHorizontalOverflow(page, "Mobile Dokumen (/dokumen-agen)");

    await page.getByTestId("sample-kit-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Sample Kit dimuat",
      { timeout: 30_000 },
    );

    await page.getByTestId("mobile-tab-agen").click();
    await expect(page.getByTestId("agent-panel")).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile Agen Tab (/dokumen-agen)");

    await page.getByTestId("mobile-tab-dokumen").click();
    await expect(page.getByTestId("document-row").first()).toBeVisible();

    // 4. Buku -> Pembukuan Switcher (Jurnal & Akun <-> Rekonsiliasi)
    await page.getByTestId("mobile-nav-buku").click();
    await expect(page).toHaveURL(/\/jurnal-buku-besar/, { timeout: 20_000 });
    const pembukuanSwitcher = page.getByTestId("mobile-pembukuan-switcher");
    await expect(pembukuanSwitcher).toBeVisible();

    await page.getByRole("tab", { name: /Daftar Akun/ }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
    await assertNoHorizontalOverflow(
      page,
      "Mobile Jurnal & Akun (/jurnal-buku-besar)",
    );

    await pembukuanSwitcher.getByRole("link", { name: /Rekonsiliasi/ }).click();
    await expect(page).toHaveURL(/\/rekonsiliasi-anomali/, { timeout: 20_000 });
    await expect(page.getByTestId("recon-matched-count")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByTestId("bank-mutations-section")).toBeVisible();
    await assertNoHorizontalOverflow(
      page,
      "Mobile Rekonsiliasi (/rekonsiliasi-anomali)",
    );

    // 5. Persetujuan -> Pending & History tabs without overflow
    await page.getByTestId("mobile-nav-persetujuan").click();
    await expect(page).toHaveURL(/\/gerbang-persetujuan/, { timeout: 20_000 });
    await expect(page.getByTestId("approval-tab-pending")).toBeVisible();
    await assertNoHorizontalOverflow(
      page,
      "Mobile Gerbang Persetujuan (/gerbang-persetujuan)",
    );
    await page.getByTestId("approval-tab-history").click();
    await expect(page.getByTestId("approval-tab-history")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // 6. Laporan -> Section tabs & Mobile Export Bottom Sheet
    await page.getByTestId("mobile-nav-laporan").click();
    await expect(page).toHaveURL(/\/laporan-pajak/, { timeout: 20_000 });
    await expect(page.getByTestId("income-statement-section")).toBeVisible();
    await assertNoHorizontalOverflow(
      page,
      "Mobile Laporan Keuangan (/laporan-pajak)",
    );

    await page.getByRole("tab", { name: "Pajak" }).click();
    await expect(page.getByTestId("tax-summary-section")).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile Laporan Pajak");

    await page.getByRole("tab", { name: "Regulasi" }).click();
    await expect(page.getByTestId("regulation-search-section")).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile Laporan Regulasi");

    await page.getByRole("tab", { name: "Jejak Audit" }).click();
    await expect(page.getByTestId("audit-log-section")).toBeVisible();
    await assertNoHorizontalOverflow(page, "Mobile Laporan Jejak Audit");

    await page.getByTestId("mobile-export-sheet-trigger").click();
    const exportSheet = page.getByTestId("mobile-export-sheet");
    await expect(exportSheet).toBeVisible();
    await expect(page.getByTestId("mobile-export-pdf-financial")).toBeVisible();
    await expect(page.getByTestId("mobile-export-pdf-tax")).toBeVisible();
    await expect(page.getByTestId("mobile-export-csv-ledger")).toBeVisible();
    await expect(page.getByTestId("mobile-export-csv-income")).toBeVisible();
    await expect(page.getByTestId("mobile-export-csv-balance")).toBeVisible();
    await expect(page.getByTestId("mobile-export-csv-tax")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(exportSheet).toBeHidden();

    // Clean reset via mobile overflow menu
    await page.getByTestId("mobile-overflow-button").click();
    await page.getByTestId("mobile-reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
    );
  });
});
