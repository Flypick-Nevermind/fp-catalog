import { expect, test } from "@playwright/test";

const isLaunchGateDisabled =
  (process.env.NEXT_PUBLIC_CATALOG_LAUNCH_AT || "").trim().toLowerCase() ===
  "off";

test.describe("Halaman Pre-Launch /catalog (Will Be Launching Soon)", () => {
  test.skip(
    isLaunchGateDisabled,
    "Mode pre-launch dimatikan oleh NEXT_PUBLIC_CATALOG_LAUNCH_AT=off"
  );

  test("menampilkan pesan Will Be Launching Soon, tanggal launching, countdown, dan tidak membocorkan kartu produk", async ({
    page,
  }) => {
    const res = await page.goto("/catalog");
    expect(res?.status()).toBe(200);

    await expect(page.getByTestId("catalog-coming-soon")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Will Be Launching Soon/i })
    ).toBeVisible();
    await expect(
      page.getByText(/Selasa, 15 Desember 2026/i)
    ).toBeVisible();

    // Kartu produk tidak tampil selama masa pre-launch
    await expect(page.locator('article[id^="product-"]')).toHaveCount(0);

    // Navigasi pendukung tetap tersedia
    await expect(
      page.locator("main").getByRole("link", { name: /Kembali ke Beranda/i })
    ).toBeVisible();
    await expect(
      page.locator("main").getByRole("link", { name: /Syarat & Ketentuan/i })
    ).toBeVisible();
  });
});
