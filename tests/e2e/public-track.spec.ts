import { expect, test } from "@playwright/test";

test.describe("Tracking Order Publik (/track)", () => {
  test("halaman /track tampil lengkap dengan form dan panduan", async ({
    page,
  }) => {
    await page.goto("/track");

    await expect(
      page.getByRole("heading", { name: /Lacak Status Order Anda/i })
    ).toBeVisible();
    await expect(page.locator("#track-order-code")).toBeVisible();
    await expect(page.locator("#track-phone-last4")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Lacak Order/i })
    ).toBeVisible();
    await expect(
      page.getByText(/Masukkan Kode Order/i)
    ).toBeVisible();
  });

  test("query ?code= mengisi otomatis kode order sesuai case aslinya", async ({
    page,
  }) => {
    await page.goto("/track?code=OM-20261204-7a94fa53");

    await expect(page.locator("#track-order-code")).toHaveValue(
      "OM-20261204-7a94fa53"
    );
  });

  test("menampilkan pesan validasi client-side saat input tidak lengkap", async ({
    page,
  }) => {
    await page.goto("/track");

    await page.locator("#track-order-code").fill("AB");
    await page.locator("#track-phone-last4").fill("12");
    await page.getByRole("button", { name: /Lacak Order/i }).click();

    await expect(page.getByRole("alert")).toBeVisible();
  });

  test("menampilkan detail order, timeline, item, dan biaya external saat respons sukses", async ({
    page,
  }) => {
    await page.route("**/api/public/orders/track", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "aef60bbc-4fbe-4400-93c1-e76ae9f85f6c",
            code: "OM-20261204-7a94fa53",
            batch_title: "PO Batch #14",
            customer_name: "Fajar Nugroho",
            pic_name: "Alila",
            current_status_code: "shipped",
            current_status_name: "Dikirim ke Indonesia",
            total_amount: 350000,
            is_voided: false,
            created_at: "2026-04-01T08:00:00Z",
            updated_at: "2026-04-03T10:30:00Z",
            items: [
              {
                id: "item-1",
                name: "Matcha Uji Ceremonial",
                qty: 2,
                unit_price: 150000,
                subtotal: 300000,
                line_type: "item",
              },
            ],
            external_costs: [
              {
                id: "ext-1",
                deskripsi: "Ongkir Domestik",
                price: 50000,
                line_type: "cost",
              },
            ],
            status_events: [
              {
                id: "ev-1",
                status_name: "Lunas",
                note: "Pembayaran dikonfirmasi",
                at: "2026-04-01T09:00:00Z",
              },
              {
                id: "ev-2",
                status_name: "Dikirim ke Indonesia",
                note: "Resi bagasi kargo JP-991",
                at: "2026-04-03T10:30:00Z",
              },
            ],
          },
        }),
      });
    });

    await page.goto("/track?code=OM-20261204-7a94fa53");
    await page.locator("#track-phone-last4").fill("6780");
    await page.getByRole("button", { name: /Lacak Order/i }).click();

    await expect(
      page.getByRole("heading", { name: "OM-20261204-7a94fa53" })
    ).toBeVisible();
    await expect(page.getByText("PO Batch #14")).toBeVisible();
    await expect(page.getByText("Fajar Nugroho")).toBeVisible();
    await expect(page.getByText("Alila")).toHaveCount(0);
    await expect(page.getByText("Matcha Uji Ceremonial")).toBeVisible();
    await expect(page.getByText("Ongkir Domestik")).toBeVisible();
    await expect(page.getByText("Resi bagasi kargo JP-991")).toBeVisible();
    await expect(page.getByText("Ringkasan Pembayaran")).toBeVisible();
    await expect(page.getByText("Total Keseluruhan Tagihan")).toBeVisible();
  });

  test("POST /api/public/orders/track menolak input tidak valid dengan status 400", async ({
    request,
  }) => {
    const res = await request.post("/api/public/orders/track", {
      data: { code: "A", phone_last4: "12" },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});
