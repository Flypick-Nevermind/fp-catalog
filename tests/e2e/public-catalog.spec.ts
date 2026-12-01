import { expect, test } from "@playwright/test";

test.describe("Katalog Publik", () => {
  test("beranda tampil dan mengarahkan ke /catalog", async ({ page }) => {
    await page.goto("/");

    const catalogLink = page.locator('a[href="/catalog"]').first();
    await expect(catalogLink).toBeVisible();

    await catalogLink.click();
    await expect(page).toHaveURL(/\/catalog/);
    await expect(
      page.locator('article[id^="product-"]').first()
    ).toBeVisible();
  });

  test("halaman /about mengarahkan ke beranda", async ({ page }) => {
    await page.goto("/about");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('a[href="/catalog"]').first()).toBeVisible();
  });

  test("infinite scroll memuat batch baru tanpa mengacak ulang produk lama", async ({
    page,
  }) => {
    await page.goto("/catalog");

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    const initialIds = await cards.evaluateAll((els) =>
      els.map((el) => el.id)
    );

    // Scroll ke indikator bawah agar IntersectionObserver memicu fetch halaman 2
    const counter = page.getByText(/Menampilkan\s+\d+\s+dari\s+\d+\s+produk/);
    await counter.scrollIntoViewIfNeeded();

    await expect
      .poll(async () => cards.count(), { timeout: 15000 })
      .toBeGreaterThan(20);

    const updatedIds = await cards.evaluateAll((els) =>
      els.map((el) => el.id)
    );
    expect(updatedIds.slice(0, 20)).toEqual(initialIds);
  });

  test("filter kategori menampilkan loading lalu hasil sesuai dan search bekerja", async ({
    page,
  }) => {
    await page.goto("/catalog");

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    // Ambil tombol kategori pertama di sidebar desktop (setelah "Semua Produk")
    const sidebar = page.locator("aside").first();
    const categoryButtons = sidebar.locator("button").filter({
      hasNotText: /Semua Produk|Titipan|Favorit/,
    });

    const firstCategoryBtn = categoryButtons.first();
    await expect(firstCategoryBtn).toBeVisible();
    await firstCategoryBtn.click();

    // Tunggu hingga produk tampil kembali (tidak terjebak di state kosong palsu)
    await expect(cards.first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Produk Tidak Ditemukan")).toHaveCount(0);

    // Pencarian produk
    const searchInput = page.getByPlaceholder(
      "Cari nama produk, kategori, atau bahan..."
    );
    await searchInput.fill("zzznonexistentproduct99999");
    await expect(page.getByText("Produk Tidak Ditemukan")).toBeVisible({
      timeout: 15000,
    });

    // Reset semua filter
    await page.getByRole("button", { name: "Reset Semua Filter" }).click();
    await expect(cards).toHaveCount(20, { timeout: 15000 });
  });
});

test.describe("Katalog Publik - Mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("tampilan mobile responsif, drawer filter, dan infinite scroll bekerja", async ({
    page,
  }) => {
    await page.goto("/catalog");

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    // Pill "Semua (...)" tampil di mobile dan menampilkan total > 20
    const mobileAllPill = page
      .getByRole("button", { name: /^Semua \(\d+\)$/ })
      .first();
    await expect(mobileAllPill).toBeVisible();
    const pillText = (await mobileAllPill.textContent()) || "";
    const match = pillText.match(/Semua \((\d+)\)/);
    expect(Number(match?.[1] ?? 0)).toBeGreaterThan(20);

    // Buka drawer filter mobile
    await page.getByRole("button", { name: "Filter", exact: true }).click();
    const drawerHeader = page.locator(".fixed").getByText("Filter Katalog");
    await expect(drawerHeader).toBeVisible();
    const applyBtn = page.getByRole("button", { name: /Lihat .+ Produk/ });
    await expect(applyBtn).toBeVisible();
    await applyBtn.click();
    await expect(drawerHeader).toHaveCount(0);

    // Scroll ke bawah pada mobile untuk memicu infinite scroll
    const counter = page.getByText(/Menampilkan\s+\d+\s+dari\s+\d+\s+produk/);
    await counter.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => cards.count(), { timeout: 15000 })
      .toBeGreaterThan(20);
  });
});
