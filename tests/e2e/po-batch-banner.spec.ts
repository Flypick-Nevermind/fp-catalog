import { expect, test } from "@playwright/test";

test.describe("PO Batch Schedule & Countdown Banner", () => {
  test("banner utama PO Batch tampil di atas halaman /catalog dari API publik", async ({
    page,
  }) => {
    await page.route("**/api/public/po-batches/next", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "batch-e2e-1",
            title: "PO Batch #14",
            description: "Estimasi tiba di Indonesia 20–23 Des.",
            end_date: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
          },
        }),
      });
    });

    await page.goto("/catalog", { waitUntil: "networkidle" });

    const banner = page.locator(
      '[data-testid="po-batch-banner"][data-variant="banner"]'
    );
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("PO Batch #14");
    await expect(banner).toContainText(/Tutup dalam/i);
    await expect(banner).toContainText(/Tutup PO:/i);
  });

  test("strip kompak PO Batch tampil di halaman detail produk dan drawer daftar titipan", async ({
    page,
  }) => {
    await page.route("**/api/public/po-batches/next", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "batch-e2e-2",
            title: "PO Batch #14",
            description: "",
            end_date: new Date(Date.now() + 36 * 3600 * 1000).toISOString(),
          },
        }),
      });
    });

    await page.goto("/catalog", { waitUntil: "networkidle" });

    const firstCard = page.locator('article[id^="product-"]').first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByRole("link", { name: "Detail", exact: true }).click();
    await expect(page).toHaveURL(/\/product\/.+/, { timeout: 15000 });

    const detailStrip = page
      .locator('[data-testid="po-batch-banner"][data-variant="compact"]')
      .first();
    await expect(detailStrip).toBeVisible();
    await expect(detailStrip).toContainText("PO Batch #14");
    await expect(detailStrip).toContainText(/Tutup dalam/i);

    // Tambah ke daftar titipan lalu buka drawer untuk melihat pengingat di footer drawer
    await page
      .getByRole("button", { name: /Tambah ke Daftar Titipan/i })
      .click();
    await page.getByRole("button", { name: /Daftar Titipan \(1\)/i }).click();
    await expect(page.getByText("Daftar Titipan Jastip")).toBeVisible();

    await expect(
      page.locator('[data-testid="po-batch-banner"][data-variant="compact"]')
    ).toHaveCount(2);
  });

  test("banner tidak tampil jika tidak ada PO batch aktif", async ({ page }) => {
    await page.route("**/api/public/po-batches/next", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: null }),
      });
    });

    await page.goto("/catalog", { waitUntil: "networkidle" });

    await expect(
      page.locator('[data-testid="po-batch-banner"]')
    ).toHaveCount(0);
  });
});
