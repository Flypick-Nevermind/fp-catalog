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
    await page.goto("/catalog", { waitUntil: "networkidle" });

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
      "Cari nama produk, SKU, kategori, atau bahan..."
    );
    await searchInput.fill("zzznonexistentproduct99999");
    await expect(page.getByText("Produk Tidak Ditemukan")).toBeVisible({
      timeout: 15000,
    });

    // Reset semua filter
    await page.getByRole("button", { name: "Reset Semua Filter" }).click();
    await expect(cards).toHaveCount(20, { timeout: 15000 });
  });

  test("pencarian berdasarkan SKU via /api/public/products?sku= bekerja", async ({
    request,
  }) => {
    const listRes = await request.get("/api/public/products?page=1&per_page=1");
    expect(listRes.status()).toBe(200);
    const listBody = await listRes.json();
    const firstProduct = listBody.data?.items?.[0];
    const targetSku: string =
      firstProduct?.sku ?? firstProduct?.cheapest_variant?.sku ?? "FP001";

    const res = await request.get(
      `/api/public/products?sku=${encodeURIComponent(targetSku)}`
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data?.items)).toBe(true);
    expect(body.data.items.length).toBeGreaterThan(0);

    const matchedItem = body.data.items[0];
    const matchedSku = matchedItem.sku ?? matchedItem.cheapest_variant?.sku;
    expect(matchedSku).toBe(targetSku);
  });

  test("sorting harga dan filter rentang harga bekerja tanpa error", async ({
    page,
  }) => {
    await page.goto("/catalog", { waitUntil: "networkidle" });

    const cards = page.locator('article[id^="product-"]');
    await expect(cards).toHaveCount(20);

    // Pilih sorting desktop "Harga: Termurah – Termahal"
    const desktopSort = page
      .locator('select[aria-label="Urutkan produk"]')
      .last();
    await expect(desktopSort).toBeVisible();
    await desktopSort.selectOption("price-asc");
    await expect(cards.first()).toBeVisible({ timeout: 15000 });

    // Pastikan harga produk pertama <= harga produk kedua
    const prices = await cards.evaluateAll((els) =>
      els.slice(0, 5).map((el) => {
        const match = (el.textContent || "").match(/Rp\s*([\d.]+)/);
        return match ? Number(match[1].replace(/\./g, "")) : 0;
      })
    );
    expect(prices.length).toBeGreaterThanOrEqual(2);
    expect(prices[0]).toBeLessThanOrEqual(prices[1]);

    // Klik salah satu filter rentang harga di desktop (bukan "Semua Harga")
    const priceBtn = page
      .getByRole("button", { name: /< Rp|Rp \d|>\s*Rp/i })
      .first();
    await expect(priceBtn).toBeVisible();
    await priceBtn.click();

    // Halaman tetap stabil (menampilkan produk atau state kosong yang valid)
    await expect(
      cards.first().or(page.getByText("Produk Tidak Ditemukan"))
    ).toBeVisible({ timeout: 10000 });
  });

  test("halaman /offline dan endpoint /api/public/ads merespons dengan benar", async ({
    page,
    request,
  }) => {
    await page.goto("/offline");
    await expect(
      page.getByRole("heading", { name: "Koneksi Internet Terputus" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Coba Lagi" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Buka Katalog" })
    ).toBeVisible();

    const adsRes = await request.get("/api/public/ads");
    expect(adsRes.status()).toBe(200);
    const adsBody = await adsRes.json();
    expect(Array.isArray(adsBody.slots)).toBe(true);
    expect(adsBody.slots).toHaveLength(3);

    const invalidTrackRes = await request.post(
      "/api/public/ads/test-invalid/track",
      {
        data: { event: "invalid_event" },
      }
    );
    expect(invalidTrackRes.status()).toBe(400);
  });

  test("halaman detail iklan /ads/[id] dan endpoint tracking bekerja saat ada iklan aktif", async ({
    page,
    request,
  }) => {
    const adsRes = await request.get("/api/public/ads");
    expect(adsRes.status()).toBe(200);
    const adsBody = await adsRes.json();
    const activeAd = (adsBody.slots as Array<{ id: string; name?: string } | null>).find(
      Boolean
    );

    test.skip(!activeAd, "Tidak ada iklan aktif saat ini di environment test");

    await page.goto(`/ads/${activeAd!.id}`);
    await expect(
      page.getByRole("link", { name: "Kembali ke Katalog" })
    ).toBeVisible();
    if (activeAd!.name) {
      await expect(page.getByText(activeAd!.name).first()).toBeVisible();
    }

    const trackRes = await request.post(`/api/public/ads/${activeAd!.id}/track`, {
      data: { event: "impression" },
    });
    expect([200, 204]).toContain(trackRes.status());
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
