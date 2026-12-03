import { expect, test } from "@playwright/test";

test.describe("Admin Panel - Autentikasi & Proteksi Rute", () => {
  test("rute admin terproteksi mengarahkan ke /admin/login jika belum login", async ({
    page,
  }) => {
    await page.goto("/admin/products");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(
      page.getByRole("heading", { name: "Admin Panel Katalog" })
    ).toBeVisible();
  });

  test("form login admin memvalidasi kredensial yang salah", async ({
    page,
  }) => {
    await page.goto("/admin/login");

    await page.locator("#admin-email").fill("invalid-e2e@flypick.id");
    await page.locator("#admin-password").fill("wrong-password-123");
    await page.getByRole("button", { name: "Masuk ke Dashboard" }).click();

    // Pastikan tetap di halaman login dan menampilkan pesan error
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(
      page.locator("form").locator("..").locator(".bg-red-50")
    ).toBeVisible({ timeout: 15000 });
  });
});
