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
    const main = page.getByRole("main");
    await expect(main.getByText("PO Batch #14")).toBeVisible();
    await expect(main.getByText("Fajar Nugroho")).toBeVisible();
    await expect(page.getByText("Alila")).toHaveCount(0);
    await expect(main.getByText("Matcha Uji Ceremonial")).toBeVisible();
    await expect(main.getByText("Ongkir Domestik")).toBeVisible();
    await expect(main.getByText("Resi bagasi kargo JP-991")).toBeVisible();
    await expect(main.getByText("Ringkasan Pembayaran")).toBeVisible();
    await expect(main.getByText("Total Keseluruhan Tagihan")).toBeVisible();
    await expect(
      main.getByRole("button", { name: /Cetak \/ Simpan PDF/i })
    ).toBeVisible();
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

  test("POST /api/public/order-payments/[id]/image menolak request tanpa file dengan status 400", async ({
    request,
  }) => {
    const res = await request.post(
      "/api/public/order-payments/pay-invalid-id/image",
      {
        multipart: {},
      }
    );
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  test("menampilkan tagihan pembayaran, refund, validasi upload, dan update status saat upload bukti sukses", async ({
    page,
  }) => {
    await page.route("**/api/public/orders/track", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            code: "OM-20261223-PAYTEST",
            customer_name: "Fajar",
            current_status_code: "waiting",
            current_status_name: "Menunggu",
            total_amount: 150000,
            is_voided: false,
            created_at: "2026-12-23T10:00:00Z",
            items: [
              {
                id: "item-1",
                name: "Produk Tes",
                qty: 1,
                unit_price: 150000,
                subtotal: 150000,
                line_type: "item",
              },
            ],
            external_costs: [],
            status_events: [],
            payments: [
              {
                id: "pay-rejected-1",
                order_id: "ord-1",
                payment_type_label: "Pembayaran Awal",
                bank_code: "BCA",
                account_name: "FP Store",
                account_number: "8001234567",
                amount: 150000,
                approval_status: "reject",
                approval_note: "Kurang bayar Rp 50.000",
                created_at: "2026-12-23T10:05:00Z",
              },
              {
                id: "pay-approved-1",
                order_id: "ord-1",
                payment_type_label: "Pembayaran Parsial",
                bank_code: "BCA",
                account_name: "FP Store",
                account_number: "8001234567",
                amount: 100000,
                approval_status: "approve",
                created_at: "2026-12-23T10:10:00Z",
              },
              {
                id: "pay-waiting-1",
                order_id: "ord-1",
                payment_type_label: "Pelunasan Sisa",
                bank_code: "BCA",
                account_name: "FP Store",
                account_number: "8001234567",
                amount: 50000,
                approval_status: "waiting_payment",
                created_at: "2026-12-23T10:11:00Z",
              },
            ],
            payment_reversals: [
              {
                id: "rev-1",
                order_id: "ord-1",
                bank_code: "BRI",
                bank_account_name: "Fajar",
                bank_account_number: "99887766",
                amount: 10000,
                url_image: "https://example.com/refund.png",
                note: "Refund selisih",
                created_at: "2026-12-23T10:20:00Z",
              },
            ],
          },
        }),
      });
    });

    await page.route(
      "**/api/public/order-payments/pay-waiting-1/image",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              id: "pay-waiting-1",
              order_id: "ord-1",
              payment_type_label: "Pelunasan Sisa",
              bank_code: "BCA",
              account_name: "FP Store",
              account_number: "8001234567",
              amount: 50000,
              image_url: "https://example.com/proof-50k.png",
              approval_status: "waiting_approval",
              created_at: "2026-12-23T10:11:00Z",
            },
          }),
        });
      }
    );

    await page.goto("/track?code=OM-20261223-PAYTEST");
    await page.locator("#track-phone-last4").fill("1234");
    await page.getByRole("button", { name: /Lacak Order/i }).click();

    const main = page.getByRole("main");
    await expect(
      main.getByText("Status Pembayaran & Tagihan")
    ).toBeVisible();
    await expect(main.getByText("Kurang bayar Rp 50.000")).toBeVisible();
    await expect(main.getByText("Disetujui / Lunas")).toBeVisible();
    await expect(
      main.getByText("Riwayat Pengembalian Dana / Refund (1)")
    ).toBeVisible();
    await expect(main.getByText("Refund selisih")).toBeVisible();

    const fileInput = page.locator(
      'input[type="file"][accept*=".png"]'
    );

    // File non-gambar (.pdf) harus ditolak client-side
    await fileInput.setInputFiles({
      name: "bukti.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4"),
    });
    await expect(
      page.getByText(/Format file harus \.jpg, \.jpeg, \.png, atau \.webp/i)
    ).toBeVisible();

    // File .png valid berhasil upload dan status berubah ke Menunggu Verifikasi
    await fileInput.setInputFiles({
      name: "bukti.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });

    await expect(main.getByText("Menunggu Verifikasi")).toBeVisible();
    await expect(
      page.getByText(/Bukti pembayaran berhasil dikirim/i)
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Lihat Bukti Bayar/i })
    ).toBeVisible();

    // Uji modal preview Bukti Refund dapat dibuka dan ditutup
    await page.getByRole("button", { name: /Bukti Refund/i }).click();
    await expect(page.getByText("Bukti Pembayaran / Refund")).toBeVisible();
    await page.locator('img[alt="Bukti pembayaran"]').waitFor({ state: "visible" });
    await page.getByText("Bukti Pembayaran / Refund").locator("..").locator("button").click();
    await expect(page.getByText("Bukti Pembayaran / Refund")).toHaveCount(0);
  });

  test("negative cases di /track: order 404, file > 5MB, dan upload 409 status final ditangani rapi", async ({
    page,
  }) => {
    // 1. Order tidak ditemukan (404)
    await page.route("**/api/public/orders/track", async (route) => {
      const body = route.request().postDataJSON() as { code?: string };
      if (body.code === "OM-NOTFOUND-404") {
        await route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: {
              message: "Order tidak ditemukan atau 4 digit terakhir nomor HP tidak cocok.",
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            code: "OM-FINAL-409",
            customer_name: "Budi",
            current_status_code: "waiting",
            current_status_name: "Menunggu",
            total_amount: 50000,
            is_voided: false,
            created_at: "2026-12-23T10:00:00Z",
            items: [
              { id: "i1", name: "Item 1", qty: 1, unit_price: 50000, subtotal: 50000 },
            ],
            external_costs: [],
            status_events: [],
            payments: [
              {
                id: "pay-409",
                order_id: "ord-409",
                payment_type_label: "Tagihan 1",
                bank_code: "BCA",
                account_name: "FP Store",
                account_number: "8001234567",
                amount: 50000,
                approval_status: "waiting_payment",
              },
            ],
            payment_reversals: [],
          },
        }),
      });
    });

    await page.route("**/api/public/order-payments/pay-409/image", async (route) => {
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { message: "status sudah final" },
        }),
      });
    });

    await page.goto("/track?code=OM-NOTFOUND-404");
    await page.locator("#track-phone-last4").fill("9999");
    await page.getByRole("button", { name: /Lacak Order/i }).click();
    await expect(
      page.getByText(/Order tidak ditemukan atau 4 digit terakhir nomor HP tidak cocok/i)
    ).toBeVisible();

    // 2. Order ketemu lalu coba upload file > 5 MB dan upload 409 final
    await page.locator("#track-order-code").fill("OM-FINAL-409");
    await page.locator("#track-phone-last4").fill("1111");
    await page.getByRole("button", { name: /Lacak Order/i }).click();

    await expect(page.getByText("Status Pembayaran & Tagihan")).toBeVisible();
    const fileInput = page.locator('input[type="file"][accept*=".png"]');

    // > 5 MB ditolak client-side
    const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 100, 0x41);
    await fileInput.setInputFiles({
      name: "oversized.png",
      mimeType: "image/png",
      buffer: bigBuffer,
    });
    await expect(
      page.getByText(/Ukuran bukti pembayaran maksimal 5 MB/i)
    ).toBeVisible();

    // Backend menolak 409 status sudah final
    await fileInput.setInputFiles({
      name: "valid.png",
      mimeType: "image/png",
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await expect(page.getByText(/status sudah final/i)).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Menunggu Pembayaran")
    ).toBeVisible();
  });
});
