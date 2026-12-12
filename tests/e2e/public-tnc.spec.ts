import { expect, test } from "@playwright/test";

test.describe("Halaman Syarat & Ketentuan Publik (/tnc)", () => {
  test("halaman /tnc tampil rapi dengan navigasi kembali ke katalog", async ({
    page,
  }) => {
    const res = await page.goto("/tnc");
    expect(res?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Syarat & Ketentuan" })
    ).toBeVisible();

    const backLink = page.getByRole("link", { name: "Kembali ke Katalog" });
    await expect(backLink).toBeVisible();
    await expect(backLink).toHaveAttribute("href", "/catalog");
  });

  test("footer /catalog memiliki tautan menuju /tnc", async ({ page }) => {
    await page.goto("/catalog");

    const tncLink = page
      .locator("footer")
      .getByRole("link", { name: "Syarat & Ketentuan" });
    await expect(tncLink).toBeVisible();
    await tncLink.click();

    await expect(page).toHaveURL(/\/tnc$/);
    await expect(
      page.getByRole("heading", { name: "Syarat & Ketentuan" })
    ).toBeVisible();
  });
});
