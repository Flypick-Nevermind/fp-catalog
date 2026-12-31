import { expect, test } from "@playwright/test";

test.describe("Public Request by Link (/request)", () => {
  test("halaman /request dapat dibuka dan mendukung alur buat & cek request (mocked)", async ({
    page,
  }) => {
    await page.route("**/api/public/order-requests", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              id: "req-e2e-1",
              cust_name: "Budi E2E",
              cust_number: "081234567890",
              is_lock: false,
              links: [],
              created_at: "2026-12-30T10:00:00Z",
              updated_at: "2026-12-30T10:00:00Z",
            },
          }),
        });
      } else {
        await route.continue();
      }
    });

    await page.route(
      "**/api/public/order-requests/by-number/081234567890",
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: [
              {
                id: "req-e2e-1",
                cust_name: "Budi E2E",
                cust_number: "081234567890",
                is_lock: false,
                created_at: "2026-12-30T10:00:00Z",
                updated_at: "2026-12-30T10:00:00Z",
                links: [
                  {
                    id: "link-e2e-1",
                    order_request_id: "req-e2e-1",
                    url_link: "https://item.taobao.com/item.htm?id=123",
                    description: "Warna hitam",
                    qty: 2,
                    name: "Tas Kanvas",
                    price: 50,
                    product_class_id: "pc-1",
                    calculated_price: 200000,
                    created_at: "2026-12-30T10:00:00Z",
                    updated_at: "2026-12-30T10:00:00Z",
                  },
                ],
              },
            ],
          }),
        });
      }
    );

    await page.route("**/api/public/order-requests/check/req-e2e-1", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            order_request_id: "req-e2e-1",
            ready: true,
            not_ready_links: [],
          },
        }),
      });
    });

    await page.route("**/api/public/order-requests/convert/req-e2e-1", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            order_id: "ord-e2e-1",
            order_code: "OM-20261230-E2E",
          },
        }),
      });
    });

    await page.goto("/request");
    await expect(
      page.getByRole("heading", { name: "Titip Beli via Link Produk" })
    ).toBeVisible();

    await page.getByPlaceholder("Contoh: Budi Santoso").fill("Budi E2E");
    await page.getByPlaceholder("Contoh: 081234567890").fill("081234567890");
    await page
      .getByPlaceholder("https://item.taobao.com/item.htm?id=...")
      .fill("https://item.taobao.com/item.htm?id=123");
    await page.getByRole("button", { name: "Kirim Request" }).click();

    await expect(page.getByText("Tas Kanvas")).toBeVisible();
    await page.getByRole("button", { name: "Cek Kesiapan Order" }).click();
    await expect(
      page.getByRole("button", { name: "Konversi Jadi Order" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Konversi Jadi Order" }).click();
    await expect(
      page.getByText("OM-20261230-E2E", { exact: true })
    ).toBeVisible();
  });

  test("negative case: lookup nomor tidak ditemukan menampilkan pesan error", async ({
    page,
  }) => {
    await page.route(
      "**/api/public/order-requests/by-number/089999999999",
      async (route) => {
        await route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            error: { message: "Request tidak ditemukan" },
          }),
        });
      }
    );

    await page.goto("/request?number=089999999999");
    await expect(page.getByText("Request tidak ditemukan")).toBeVisible();
  });
});
