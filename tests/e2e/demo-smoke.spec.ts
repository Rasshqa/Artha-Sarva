import { expect, test } from "@playwright/test";

test.describe("Artha Sarva Preliminary 1-Take Demo Journey E2E", () => {
  test("completes Instant Demo Mode -> Sample Kit -> Agen Pembukuan trace -> Gerbang Persetujuan -> balanced Neraca/Laba Rugi/Pajak/Jejak Audit -> Reset Data Demo", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Reset demo state via UI after loading to guarantee clean start
    await page.goto("/");
    await expect(page.getByTestId("synthetic-data-banner")).toBeVisible();
    await expect(page.getByTestId("synthetic-data-banner")).toContainText(
      "Mode Demo Instan",
    );
    await expect(page.getByTestId("synthetic-data-banner")).toContainText(
      "100% sintetis/fiktif",
    );

    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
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
    await expect(page.getByTestId("dashboard-period-status")).toContainText(
      "Terbuka",
    );
    await expect(page.getByTestId("dashboard-pending-approvals")).toHaveText("0");
    await expect(page.getByTestId("dashboard-open-anomalies")).toHaveText("0");

    // 2. Dokumen & Agen -> Muat Sampel Nota & Mutasi BCA
    await page.getByRole("link", { name: "Dokumen & Agen" }).click();
    await expect(
      page.getByRole("heading", { name: "Dokumen Sumber & Agen Pembukuan" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: /Muat Sampel Nota & Mutasi BCA/i })
      .click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Sample Kit dimuat",
      { timeout: 30_000 },
    );

    // 3. Run Agen Pembukuan (direct trigger) and verify live execution trace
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
    expect(traceStepsText.some((t) => t.includes("create_draft_journal"))).toBe(
      true,
    );
    expect(traceStepsText.some((t) => t.includes("request_post_journals"))).toBe(
      true,
    );
    expect(traceStepsText.some((t) => t.includes("GERBANG HITL"))).toBe(true);

    // 4. Verify live Dashboard KPIs updated (open anomalies & pending approvals > 0)
    await page.getByRole("link", { name: "Dashboard" }).click();
    const pendingText = await page
      .getByTestId("dashboard-pending-approvals")
      .textContent();
    expect(Number(pendingText?.trim() ?? "0")).toBeGreaterThanOrEqual(1);
    const anomalyText = await page
      .getByTestId("dashboard-open-anomalies")
      .textContent();
    expect(Number(anomalyText?.trim() ?? "0")).toBeGreaterThanOrEqual(1);

    // 5. Gerbang Persetujuan -> Approve one item & Reject another (when >= 2)
    await page.getByRole("link", { name: /Gerbang Persetujuan/ }).first().click();
    await expect(
      page.getByRole("heading", { name: "Gerbang Persetujuan" }),
    ).toBeVisible();

    const cards = page.getByTestId("approval-request-card");
    await expect(cards.first()).toBeVisible({ timeout: 20_000 });
    const initialCardCount = await cards.count();
    expect(initialCardCount).toBeGreaterThanOrEqual(1);

    await page.getByTestId("approve-button").first().click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Jurnal Terposting berhasil dibukukan",
      { timeout: 20_000 },
    );

    if ((await page.getByTestId("reject-approval-button").count()) > 0) {
      await page.getByTestId("reject-approval-button").first().click();
      await page
        .getByPlaceholder(/Klasifikasi akun beban/i)
        .fill("Ditolak dalam uji coba E2E untuk verifikasi Jejak Audit");
      await page.getByTestId("confirm-reject-button").click();
      await expect(page.getByTestId("workspace-notice")).toContainText(
        "ditolak",
        { timeout: 20_000 },
      );
    }

    // 6. Laporan & Pajak -> verify balanced Neraca, Laba Rugi, Ringkasan Pajak citations & Jejak Audit
    await page.getByRole("link", { name: /Laporan & Pajak/ }).click();
    await expect(page.getByTestId("income-statement-section")).toBeVisible();
    await expect(page.getByTestId("balance-sheet-section")).toBeVisible();
    await expect(page.getByTestId("neraca-balance-badge")).toContainText(
      "Seimbang",
    );
    await expect(page.getByTestId("tax-summary-section")).toBeVisible();
    await expect(page.getByTestId("tax-citation-link").first()).toBeVisible({
      timeout: 20_000,
    });
    expect(await page.getByTestId("tax-citation-link").count()).toBeGreaterThan(
      0,
    );

    await expect(page.getByTestId("audit-log-section")).toBeVisible();
    await expect(page.getByTestId("audit-log-row").first()).toBeVisible({
      timeout: 20_000,
    });
    const auditRowsText = await page
      .getByTestId("audit-log-row")
      .allTextContents();
    expect(auditRowsText.length).toBeGreaterThan(0);
    expect(auditRowsText.some((t) => t.includes("Agen Pembukuan"))).toBe(true);

    // 7. Switch Entitas to PKP and verify Command Bar runs through the same orchestrator
    const pkpOptionValue = await switcher
      .locator("option", { hasText: "CV Dagang Sejahtera Mandiri" })
      .getAttribute("value");
    await switcher.selectOption(pkpOptionValue!);
    await expect(page.getByTestId("active-entity-tax-badge")).toHaveText("PKP");
    await expect(page.getByTestId("tax-regime-summary")).toContainText(
      "Rezim PKP",
    );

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
    await expect(page.getByTestId("agent-run-status")).toContainText("Selesai", {
      timeout: 30_000,
    });

    // 8. Verify Jurnal & Buku Besar (PKP Daftar Akun)
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
    await expect(page.getByTestId("coa-table")).toContainText("PPN Masukan");
    await expect(page.getByTestId("coa-table")).toContainText("PPN Keluaran");

    // 9. Reset Data Demo restores the clean 2-Entitas seeded state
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
    await expect(
      page.getByRole("link", { name: /Gerbang Persetujuan/ }).first(),
    ).toBeVisible();
    await page.getByRole("link", { name: "Jurnal & Buku Besar" }).click();
    await expect(page.getByTestId("coa-table")).toBeVisible();
  });
});
