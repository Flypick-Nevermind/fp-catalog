import { expect, test } from "@playwright/test";

test.describe("Admin Panel - Autentikasi & Proteksi Rute", () => {
  test("rute admin terproteksi mengarahkan ke /admin/login jika belum login", async ({
    page,
  }) => {
    for (const route of [
      "/admin",
      "/admin/products",
      "/admin/products/new",
      "/admin/categories",
      "/admin/product-classes",
      "/admin/price-rules",
      "/admin/yuan-rates",
      "/admin/banks",
      "/admin/order-payments",
      "/admin/whatsapp",
      "/admin/ads",
      "/admin/ads/new",
      "/admin/users",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/admin\/login/);
      await expect(
        page.getByRole("heading", { name: "Admin Panel Katalog" })
      ).toBeVisible();
    }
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

  test("cookie JWT palsu tanpa signature valid ditolak dan diarahkan ke /admin/login", async ({
    context,
    page,
  }) => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        email: "attacker@evil.com",
        role: "superadmin",
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");
    const forgedJwt = `${header}.${payload}.forgedsignature`;

    await context.addCookies([
      {
        name: "fp_admin_session",
        value: forgedJwt,
        domain: "127.0.0.1",
        path: "/",
      },
    ]);

    for (const route of [
      "/admin",
      "/admin/categories",
      "/admin/product-classes",
      "/admin/price-rules",
      "/admin/yuan-rates",
      "/admin/banks",
      "/admin/order-payments",
      "/admin/whatsapp",
      "/admin/ads",
      "/admin/users",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/admin\/login/);
    }
  });

  test("rute order management dan status order terproteksi saat belum login atau JWT palsu", async ({
    context,
    page,
  }) => {
    for (const route of [
      "/admin/orders",
      "/admin/orders/new",
      "/admin/order-requests",
      "/admin/order-requests/test-req-id",
      "/admin/po-batches",
      "/admin/po-batches/test-batch-id",
      "/admin/po-batch-reports",
      "/admin/third-parties",
      "/admin/order-statuses",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/admin\/login/);
    }

    const header = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" })
    ).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        email: "attacker@evil.com",
        role: "superadmin",
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");

    await context.addCookies([
      {
        name: "fp_admin_session",
        value: `${header}.${payload}.forgedsignature`,
        domain: "127.0.0.1",
        path: "/",
      },
    ]);

    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin/order-statuses");
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin/tnc");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("security headers aktif pada response halaman", async ({ request }) => {
    const res = await request.get("/admin/login");
    expect(res.status()).toBe(200);
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin"
    );
  });
});
