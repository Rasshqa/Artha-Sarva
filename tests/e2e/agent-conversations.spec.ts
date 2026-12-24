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

test.describe("Percakapan Agen cross-page drawer, attachments & inline HITL (#22)", () => {
  test("Desktop (1440x900): opens from Arva, persists multi-turn across routes/reload, handles attachment, inline HITL reject/approve, and syncs /dokumen-agen", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/dashboard", { waitUntil: "networkidle" });
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
      { timeout: 25_000 },
    );

    // 1. Clicking Arva opens Percakapan Agen drawer with context pill
    await page.getByTestId("arva-companion-trigger").click();
    const drawer = page.getByTestId("agent-chat-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.getByTestId("chat-context-pill")).toContainText("Dashboard");
    await assertNoHorizontalOverflow(page, "Desktop /dashboard chat drawer");

    // 2. Turn 1: accounting question invokes autonomous tools & shows collapsible tool chips
    await drawer
      .getByTestId("chat-composer-input")
      .fill("Berapa laba bersih dan saldo kas saat ini?");
    await drawer.getByTestId("chat-send-button").click();

    await expect(drawer.getByTestId("chat-message-user").first()).toContainText(
      "Berapa laba bersih",
      { timeout: 30_000 },
    );
    await expect(drawer.getByTestId("chat-message-assistant").first()).toContainText(
      "Laporan Keuangan",
      { timeout: 45_000 },
    );

    const firstToolChips = drawer.getByTestId("chat-tool-chips").first();
    await expect(firstToolChips).toContainText("OTONOM");
    await firstToolChips.getByTestId("chat-tool-chips-toggle").click();
    await expect(firstToolChips).toContainText("generate_financial_statements");

    // 3. Navigate across workspace via client link -> context updates & history persists
    await drawer.getByTestId("chat-drawer-close").click();
    await expect(drawer).toBeHidden();
    await page.locator('aside a[href="/laporan-pajak"]').click();
    await expect(page).toHaveURL(/\/laporan-pajak/, { timeout: 30_000 });
    await page.getByTestId("arva-companion-trigger").click();
    await expect(drawer.getByTestId("chat-context-pill")).toContainText(
      "Laporan & Pajak",
    );
    await expect(drawer.getByTestId("chat-message-user")).toHaveCount(1);

    // 4. Reload page -> thread persists from PostgreSQL
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("arva-companion-trigger").click();
    await expect(drawer.getByTestId("chat-message-user")).toHaveCount(1, {
      timeout: 20_000,
    });
    await expect(drawer.getByTestId("chat-message-assistant")).toHaveCount(1, {
      timeout: 20_000,
    });

    // 5. Attach a Dokumen Sumber receipt directly in chat -> extracted, drafted, paused at HITL
    await drawer.getByTestId("chat-file-input").setInputFiles({
      name: "nota-kopi-chat-2026-12-16.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "PT Roastery Nusantara Jaya\nTanggal: 2026-12-16\nTotal: Rp 275.000\nPembelian biji kopi",
      ),
    });
    await expect(drawer.getByTestId("chat-composer-attachments")).toContainText(
      "nota-kopi-chat-2026-12-16.txt",
    );
    await drawer
      .getByTestId("chat-composer-input")
      .fill("Tolong catat nota terlampir ini.");
    await drawer.getByTestId("chat-send-button").click();

    await expect(drawer.getByTestId("chat-attachment-preview").first()).toContainText(
      "nota-kopi-chat-2026-12-16.txt",
      { timeout: 30_000 },
    );
    const approvalCard = drawer.getByTestId("chat-approval-card").first();
    await expect(approvalCard).toBeVisible({ timeout: 45_000 });
    await expect(approvalCard).toHaveAttribute("data-approval-status", "PENDING");
    await expect(approvalCard).toContainText("Seimbang");
    await expect(approvalCard).toContainText("Rp");

    // Inline reject validation: empty reason is blocked
    await approvalCard.getByTestId("chat-reject-button").click();
    await approvalCard.getByTestId("chat-confirm-reject-button").click();
    await expect(approvalCard.getByTestId("chat-approval-error")).toContainText(
      "minimal 3 karakter",
    );
    await approvalCard.getByRole("button", { name: "Batal" }).click();

    // Inline approve -> status updates, system outcome appended, badge updates
    await approvalCard.getByTestId("chat-approve-button").click();
    await expect(approvalCard).toHaveAttribute("data-approval-status", "APPROVED", {
      timeout: 20_000,
    });
    await expect(drawer.getByTestId("chat-message-system").first()).toContainText(
      "Disetujui",
    );

    // 6. Start a new thread and verify thread selector has 2 threads
    await drawer.getByTestId("chat-new-thread-button").click();
    await expect(drawer.getByTestId("chat-message-user")).toHaveCount(0);
    await expect(drawer.getByTestId("chat-thread-select").locator("option")).toHaveCount(
      2,
    );

    // 7. Verify sync on /dokumen-agen AgentPanel
    await drawer.getByTestId("chat-drawer-close").click();
    await page.goto("/dokumen-agen", { waitUntil: "networkidle" });
    await expect(page.getByTestId("agent-panel-chat-sync")).toBeVisible();
    await page.getByTestId("open-chat-from-agent-panel").click();
    await expect(drawer).toBeVisible();

    // Clean reset
    await drawer.getByTestId("chat-drawer-close").click();
    await page.getByTestId("reset-demo-button").click();
    await expect(page.getByTestId("workspace-notice")).toContainText(
      "Data demo berhasil dipulihkan",
      { timeout: 25_000 },
    );
  });

  test("Mobile (390x844): full-height sheet, >=48px touch targets, and zero horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard", { waitUntil: "networkidle" });

    await page.getByTestId("arva-companion-trigger").click();
    const drawer = page.getByTestId("agent-chat-drawer");
    await expect(drawer).toBeVisible();
    // Wait for drawer slide-in spring to settle so bounding boxes reflect final layout
    await page.waitForTimeout(350);

    const drawerBox = await drawer.boundingBox();
    if (!drawerBox) throw new Error("Missing drawer boundingBox");
    expect(Math.round(drawerBox.width)).toBeGreaterThanOrEqual(390);
    expect(Math.round(drawerBox.height)).toBeGreaterThanOrEqual(800);

    // Verify >=48px touch targets on primary composer/header buttons
    for (const testId of [
      "chat-drawer-close",
      "chat-new-thread-button",
      "chat-attach-button",
      "chat-send-button",
    ]) {
      const box = await drawer.getByTestId(testId).boundingBox();
      if (!box) throw new Error(`Missing boundingBox for ${testId}`);
      expect(Math.round(box.height), `${testId} height`).toBeGreaterThanOrEqual(48);
      expect(Math.round(box.width), `${testId} width`).toBeGreaterThanOrEqual(48);
    }

    await assertNoHorizontalOverflow(page, "Mobile /dashboard chat drawer");
    await drawer.getByTestId("chat-drawer-close").click();
    await expect(drawer).toBeHidden();
  });
});
