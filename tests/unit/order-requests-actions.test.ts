import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAdminSessionMock, revalidatePathMock } = vi.hoisted(() => ({
  getAdminSessionMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("@/app/actions/auth", () => ({
  getAdminSession: getAdminSessionMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

import {
  createAdminOrderRequestAction,
  createAdminOrderRequestLinkAction,
  deleteAdminOrderRequestAction,
  deleteAdminOrderRequestLinkAction,
  getAdminOrderRequestAction,
  listAdminOrderRequestLinksAction,
  listAdminOrderRequestsAction,
  updateAdminOrderRequestAction,
  updateAdminOrderRequestLinkAction,
} from "@/app/actions/order-requests";
import { calculatePriceRuleAction } from "@/app/actions/price-rules";
import {
  buildOrderRequestWhatsAppMessage,
  computeOrderRequestEstimatedTotal,
  countOrderRequestsNeedingPricing,
  isOrderRequestLinkPriced,
  type OrderRequestLinkOut,
} from "@/lib/order-requests";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("order-requests actions & helpers (positive & negative cases)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    getAdminSessionMock.mockResolvedValue({
      accessToken: "admin-token",
      user: {
        email: "admin@flypick.id",
        role: "admin",
        display_name: "Admin",
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("helpers", () => {
    const baseLink: OrderRequestLinkOut = {
      id: "l-1",
      order_request_id: "r-1",
      url_link: "https://taobao.com/1",
      qty: 2,
      name: "Tas",
      price: 100,
      product_class_id: "pc-1",
      calculated_price: 350000,
      created_at: "2026-12-30T00:00:00Z",
      updated_at: "2026-12-30T00:00:00Z",
    };

    it("detects priced vs unpriced links and computes estimated total", () => {
      expect(isOrderRequestLinkPriced(baseLink)).toBe(true);
      expect(
        isOrderRequestLinkPriced({ ...baseLink, price: null, calculated_price: null })
      ).toBe(false);
      expect(
        isOrderRequestLinkPriced({ ...baseLink, product_class_id: null })
      ).toBe(false);

      expect(
        computeOrderRequestEstimatedTotal([
          baseLink,
          { ...baseLink, id: "l-2", qty: 1, calculated_price: null },
        ])
      ).toBe(700000);
    });

    it("builds WhatsApp message with priced and unpriced items", () => {
      const msg = buildOrderRequestWhatsAppMessage(
        {
          id: "r-1",
          cust_name: "Budi",
          cust_number: "08123",
          is_lock: false,
          created_at: "2026-12-30T00:00:00Z",
          updated_at: "2026-12-30T00:00:00Z",
          links: [
            baseLink,
            {
              ...baseLink,
              id: "l-2",
              name: null,
              calculated_price: null,
              qty: 1,
            },
          ],
        },
        "https://flypick.id/request?number=08123"
      );
      expect(msg).toContain("Halo Kak Budi");
      expect(msg).toContain("Tas");
      expect(msg).toContain("700.000");
      expect(msg).toContain("Menunggu harga");
      expect(msg).toContain("https://flypick.id/request?number=08123");
    });

    it("counts order requests needing pricing", () => {
      const makeReq = (id: string, links: OrderRequestLinkOut[]) => ({
        id,
        cust_name: "Test",
        cust_number: "081",
        is_lock: false,
        links,
        created_at: "2026-12-30T00:00:00Z",
        updated_at: "2026-12-30T00:00:00Z",
      });
      expect(
        countOrderRequestsNeedingPricing([
          makeReq("1", [baseLink]),
          makeReq("2", [{ ...baseLink, price: null }]),
          makeReq("3", []),
        ])
      ).toBe(2);
    });
  });

  describe("auth & validation negative cases", () => {
    it("rejects when session is missing without calling fetch", async () => {
      getAdminSessionMock.mockResolvedValueOnce(null);
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const res = await listAdminOrderRequestsAction();
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/login/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("validates required fields on create/update/delete", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const r1 = await createAdminOrderRequestAction({
        cust_name: " ",
        cust_number: "0812",
      });
      const r2 = await getAdminOrderRequestAction("");
      const r3 = await updateAdminOrderRequestAction("id-1", {
        cust_name: "Budi",
        cust_number: " ",
      });
      const r4 = await deleteAdminOrderRequestAction("");
      const r5 = await createAdminOrderRequestLinkAction({
        order_request_id: "",
        url_link: "https://a.com",
        qty: 1,
      });
      const r6 = await updateAdminOrderRequestLinkAction("", {
        url_link: "https://a.com",
        qty: 1,
      });
      const r7 = await deleteAdminOrderRequestLinkAction("");

      for (const r of [r1, r2, r3, r4, r5, r6, r7]) {
        expect(r.success).toBe(false);
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("handles network error and backend 400/404 gracefully", async () => {
      globalThis.fetch = vi
        .fn()
        .mockRejectedValueOnce(new Error("ECONNREFUSED"))
        .mockResolvedValueOnce(
          jsonResponse({ success: false, error: { message: "Request terkunci" } }, 400)
        );

      const netErr = await listAdminOrderRequestLinksAction("r-1");
      expect(netErr.success).toBe(false);
      expect(netErr.error).toMatch(/terhubung/i);

      const apiErr = await deleteAdminOrderRequestLinkAction("l-1", "r-1");
      expect(apiErr.success).toBe(false);
      expect(apiErr.error).toBe("Request terkunci");
    });
  });

  describe("positive CRUD cases", () => {
    it("lists, gets, creates, updates, and deletes order requests", async () => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: [{ id: "r-1" }] }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "r-1" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "r-2" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "r-2", is_lock: true } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: null }));

      const listed = await listAdminOrderRequestsAction();
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);

      const detail = await getAdminOrderRequestAction("r-1");
      expect(detail.success).toBe(true);

      const created = await createAdminOrderRequestAction({
        cust_name: " Budi ",
        cust_number: " 0812 ",
        links: [{ url_link: " https://tb.cn/1 ", qty: 2, description: " Merah " }],
      });
      expect(created.success).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/order-requests");

      const updated = await updateAdminOrderRequestAction("r-2", {
        cust_name: "Budi",
        cust_number: "0812",
        is_lock: true,
      });
      expect(updated.success).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/order-requests/r-2");

      const deleted = await deleteAdminOrderRequestAction("r-2");
      expect(deleted.success).toBe(true);
    });

    it("creates and updates order request link pricing", async () => {
      const fetchSpy = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "l-1" } }))
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: { id: "l-1", calculated_price: 262500 },
          })
        );
      globalThis.fetch = fetchSpy;

      const created = await createAdminOrderRequestLinkAction({
        order_request_id: "r-1",
        url_link: "https://taobao.com/item/1",
        qty: 2,
      });
      expect(created.success).toBe(true);

      const updated = await updateAdminOrderRequestLinkAction("l-1", {
        order_request_id: "r-1",
        url_link: "https://taobao.com/item/1",
        qty: 2,
        name: "Sepatu",
        price: 100,
        product_class_id: "pc-1",
      });
      expect(updated.success).toBe(true);
      expect(updated.data?.calculated_price).toBe(262500);
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/order-requests/r-1");
    });

    it("calculates live price preview via /admin/price-rules/calculate (positive & negative)", async () => {
      const invalid = await calculatePriceRuleAction({ class_id: "", value: 100 });
      expect(invalid.success).toBe(false);

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            class_id: "pc-1",
            base: 142500,
            display_price: 171000,
            matched_rule: { id: "r-1", name: "Margin 20%", formula_type: "margin_pct", value: 20 },
          },
        })
      );

      const ok = await calculatePriceRuleAction({ class_id: "pc-1", value: 142500 });
      expect(ok.success).toBe(true);
      expect(ok.data?.display_price).toBe(171000);
    });
  });
});
