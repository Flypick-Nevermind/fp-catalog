import { expect, test } from "@playwright/test";

test.describe("Detail Produk & Keranjang Titipan", () => {
  test("buka detail produk dari katalog, tambah ke daftar titipan, buka drawer, dan hapus item", async ({
    page,
  }) => {
    await page.goto("/catalog");

    const firstCard = page.locator('article[id^="product-"]').first();
    await expect(firstCard).toBeVisible();

    // Klik link Detail pada kartu produk pertama
    await firstCard.getByRole("link", { name: "Detail", exact: true }).click();
    await expect(page).toHaveURL(/\/product\/.+/, { timeout: 15000 });

    // Tambah produk ke Daftar Titipan dari halaman detail
    const addToCartBtn = page.getByRole("button", {
      name: /Tambah ke Daftar Titipan/i,
    });
    await expect(addToCartBtn).toBeVisible();
    await addToCartBtn.click();

    // Status tombol berubah dan floating bar Daftar Titipan (1) muncul
    await expect(
      page.getByRole("button", { name: /Daftar Titipan \(1\)/i })
    ).toBeVisible();

    // Buka drawer Daftar Titipan Jastip
    await page.getByRole("button", { name: /Daftar Titipan \(1\)/i }).click();
    await expect(page.getByText("Daftar Titipan Jastip")).toBeVisible();

    // Kosongkan daftar titipan dari drawer
    await page.getByRole("button", { name: /Kosongkan Semua/i }).click();
    await expect(page.getByText("Daftar Titipan Masih Kosong")).toBeVisible();
  });

  test("simpan produk ke wishlist, filter favorit, lalu hapus dari favorit", async ({
    page,
  }) => {
    await page.goto("/catalog", { waitUntil: "networkidle" });

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    const firstCard = cards.first();
    const firstCardId = await firstCard.getAttribute("id");

    // Simpan produk pertama ke favorit
    await firstCard
      .getByRole("button", { name: "Simpan ke favorit" })
      .click();
    await expect(
      firstCard.getByRole("button", { name: "Hapus dari favorit" })
    ).toBeVisible();

    // Filter hanya favorit dan pastikan produk yang tersimpan tampil
    const favFilterBtn = page.getByRole("button", { name: /^Favorit \(1\)$/ });
    await expect(favFilterBtn).toBeVisible();
    await favFilterBtn.click();

    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("id", firstCardId!);

    // Hapus dari favorit dan pastikan counter kembali ke 0
    await cards
      .first()
      .getByRole("button", { name: "Hapus dari favorit" })
      .click();
    await expect(
      page.getByRole("button", { name: /^Favorit \(0\)$/ })
    ).toBeVisible();
  });

  test("riwayat terakhir dilihat (Recently Viewed) tampil dan bisa dihapus", async ({
    page,
  }) => {
    await page.goto("/catalog", { waitUntil: "networkidle" });

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    // Kunjungi produk pertama
    await cards.nth(0).locator("a").first().click();
    await expect(page).toHaveURL(/\/product\/.+/);
    await expect(
      page.getByRole("button", { name: /Tambah ke Daftar Titipan/i })
    ).toBeVisible();

    // Kembali ke katalog dan kunjungi produk kedua
    await page.goto("/catalog", { waitUntil: "networkidle" });
    await cards.nth(1).locator("a").first().click();
    await expect(page).toHaveURL(/\/product\/.+/);

    // Section "Terakhir Dilihat" harus muncul dan menampilkan produk pertama
    const recentlyHeading = page.getByRole("heading", {
      name: "Terakhir Dilihat",
    });
    await expect(recentlyHeading).toBeVisible({ timeout: 10000 });

    // Hapus riwayat dan pastikan section hilang
    await page.getByRole("button", { name: "Hapus Riwayat" }).click();
    await expect(recentlyHeading).toHaveCount(0);
  });
});
