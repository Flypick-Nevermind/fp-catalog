import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

function resolveLaunchEnv(): string {
  const fromEnv = process.env.NEXT_PUBLIC_CATALOG_LAUNCH_AT;
  if (fromEnv !== undefined) return fromEnv;

  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      const match = content.match(
        /^\s*NEXT_PUBLIC_CATALOG_LAUNCH_AT\s*=\s*["']?([^"'\r\n]+)["']?/m
      );
      if (match?.[1]) return match[1];
    }
  } catch {
    // Abaikan jika gagal membaca .env
  }
  return "";
}

const launchEnvValue = resolveLaunchEnv().trim().toLowerCase();
const isLaunchGateDisabled = ["off", "false", "disabled", "0", "none"].includes(
  launchEnvValue
);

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
