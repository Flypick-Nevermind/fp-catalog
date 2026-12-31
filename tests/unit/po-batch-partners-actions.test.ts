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
  createThirdPartyAction,
  deleteThirdPartyAction,
  listThirdPartiesAction,
  updateThirdPartyAction,
} from "@/app/actions/third-parties";
import {
  createPoBatchPartnerAction,
  createPoBatchPartnerOrderAction,
  createPoBatchPartnerPaymentAction,
  deletePoBatchPartnerAction,
  deletePoBatchPartnerOrderAction,
  deletePoBatchPartnerPaymentAction,
  listPoBatchPartnerOrdersAction,
  listPoBatchPartnerPaymentsAction,
  listPoBatchPartnersAction,
  updatePoBatchPartnerAction,
  updatePoBatchPartnerPaymentAction,
} from "@/app/actions/po-batch-partners";
import { listAllPoBatchOrdersAction } from "@/app/actions/po-batches";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("third-parties & po-batch-partners actions (positive & negative cases)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    getAdminSessionMock.mockResolvedValue({
      accessToken: "superadmin-token",
      user: {
        email: "super@flypick.id",
        role: "superadmin",
        display_name: "Super",
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("Auth, role guard & network failures", () => {
    it("rejects unauthenticated requests without calling fetch", async () => {
      getAdminSessionMock.mockResolvedValueOnce(null);
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const res = await listThirdPartiesAction();
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/login/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("rejects non-superadmin role on third-parties and po-batch-partners", async () => {
      getAdminSessionMock.mockResolvedValue({
        accessToken: "admin-token",
        user: { email: "admin@flypick.id", role: "admin", display_name: "Admin" },
      });
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const r1 = await listThirdPartiesAction();
      const r2 = await listPoBatchPartnersAction("batch-1");

      expect(r1.success).toBe(false);
      expect(r1.error).toMatch(/superadmin/i);
      expect(r2.success).toBe(false);
      expect(r2.error).toMatch(/superadmin/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("handles network error gracefully", async () => {
      globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error("ECONNREFUSED"));

      const res = await listPoBatchPartnerPaymentsAction("partner-1");
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/terhubung/i);
    });
  });

  describe("Third Parties CRUD", () => {
    it("lists third parties and normalizes non-array data to empty array", async () => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: [{ id: "tp-1", name: "Jastiper A" }] }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: null }));

      const ok = await listThirdPartiesAction();
      expect(ok.success).toBe(true);
      expect(ok.data).toHaveLength(1);

      const empty = await listThirdPartiesAction();
      expect(empty.success).toBe(true);
      expect(empty.data).toEqual([]);
    });

    it("validates empty name before creating third party", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const res = await createThirdPartyAction({ name: "   " });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/wajib/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("creates third party, strips blank pairs, and revalidates path", async () => {
      const fetchSpy = vi.fn().mockResolvedValueOnce(
        jsonResponse({ success: true, data: { id: "tp-1", name: "Jastiper A" } })
      );
      globalThis.fetch = fetchSpy;

      const res = await createThirdPartyAction({
        name: "  Jastiper A  ",
        phone: " 62812 ",
        description: " Jalur HK ",
        data: [
          { key: " wechat ", value: " @cn " },
          { key: "  ", value: "" },
        ],
      });

      expect(res.success).toBe(true);
      const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
      expect(sentBody).toEqual({
        name: "Jastiper A",
        phone: "62812",
        description: "Jalur HK",
        data: [{ key: "wechat", value: "@cn" }],
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/third-parties");
    });

    it("validates update/delete IDs and propagates backend errors", async () => {
      const rUpd = await updateThirdPartyAction("", { name: "Test" });
      const rDel = await deleteThirdPartyAction("");
      expect(rUpd.success).toBe(false);
      expect(rDel.success).toBe(false);

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        jsonResponse({ success: false, error: { message: "Partner tidak ditemukan" } }, 404)
      );
      const rBackendErr = await deleteThirdPartyAction("tp-missing");
      expect(rBackendErr.success).toBe(false);
      expect(rBackendErr.error).toBe("Partner tidak ditemukan");
    });
  });

  describe("PO Batch Partners, Orders & Payments", () => {
    it("creates, updates, and deletes PO batch partner", async () => {
      const invalid = await createPoBatchPartnerAction({
        po_batch_id: "",
        third_party_id: "tp-1",
        title: "Shopper",
      });
      expect(invalid.success).toBe(false);

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "pbp-1" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "pbp-1" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: null }));

      const created = await createPoBatchPartnerAction({
        po_batch_id: "batch-1",
        third_party_id: "tp-1",
        title: "  Shopper Utama ",
        notes: " Catatan ",
      });
      expect(created.success).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/po-batches/batch-1");

      const updated = await updatePoBatchPartnerAction("pbp-1", {
        po_batch_id: "batch-1",
        third_party_id: "tp-1",
        title: "Shipper",
      });
      expect(updated.success).toBe(true);

      const deleted = await deletePoBatchPartnerAction("pbp-1", "batch-1");
      expect(deleted.success).toBe(true);
    });

    it("assigns and unassigns orders on PO batch partner", async () => {
      const invalid = await createPoBatchPartnerOrderAction({
        po_batch_partner_id: "pbp-1",
        order_id: "",
      });
      expect(invalid.success).toBe(false);

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: [{ id: "po-1" }] }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "po-2" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: null }));

      const listed = await listPoBatchPartnerOrdersAction("pbp-1");
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);

      const created = await createPoBatchPartnerOrderAction(
        { po_batch_partner_id: "pbp-1", order_id: "ord-1" },
        "batch-1"
      );
      expect(created.success).toBe(true);

      const deleted = await deletePoBatchPartnerOrderAction("po-2", "batch-1");
      expect(deleted.success).toBe(true);
    });

    it("validates payment inputs and creates/updates/deletes partner payment", async () => {
      const invalidAmount = await createPoBatchPartnerPaymentAction({
        po_batch_partner_id: "pbp-1",
        bank_id: "bank-1",
        bank_account_number: "123",
        bank_account_name: "Test",
        amount: 0,
      });
      expect(invalidAmount.success).toBe(false);
      expect(invalidAmount.error).toMatch(/nominal/i);

      const fetchSpy = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "pay-1" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: { id: "pay-1" } }))
        .mockResolvedValueOnce(jsonResponse({ success: true, data: null }));
      globalThis.fetch = fetchSpy;

      const created = await createPoBatchPartnerPaymentAction(
        {
          po_batch_partner_id: "pbp-1",
          bank_id: "bank-1",
          bank_account_number: " 800123 ",
          bank_account_name: " Aldi ",
          amount: 50000.9,
          note: " DP ",
          url_image: " https://img.test/a.webp ",
        },
        "batch-1"
      );
      expect(created.success).toBe(true);
      const sentBody = JSON.parse(fetchSpy.mock.calls[0][1].body as string);
      expect(sentBody.amount).toBe(50000);
      expect(sentBody.bank_account_number).toBe("800123");

      const updated = await updatePoBatchPartnerPaymentAction(
        "pay-1",
        {
          po_batch_partner_id: "pbp-1",
          bank_id: "bank-1",
          bank_account_number: "800123",
          bank_account_name: "Aldi",
          amount: 75000,
        },
        "batch-1"
      );
      expect(updated.success).toBe(true);

      const deleted = await deletePoBatchPartnerPaymentAction("pay-1", "batch-1");
      expect(deleted.success).toBe(true);
    });
  });

  describe("listAllPoBatchOrdersAction pagination", () => {
    it("fetches multiple pages until all batch orders are collected", async () => {
      const page1Items = Array.from({ length: 100 }, (_, i) => ({
        id: `ord-${i}`,
        code: `OM-${i}`,
      }));
      const page2Items = [{ id: "ord-100", code: "OM-100" }];

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: { items: page1Items, total: 101, page: 1, per_page: 100 },
          })
        )
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: { items: page2Items, total: 101, page: 2, per_page: 100 },
          })
        );

      const res = await listAllPoBatchOrdersAction("batch-1");
      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(101);
    });

    it("stops and returns error if any page fails", async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        jsonResponse({ success: false, error: { message: "Batch tidak ditemukan" } }, 404)
      );

      const res = await listAllPoBatchOrdersAction("missing-batch");
      expect(res.success).toBe(false);
      expect(res.error).toBe("Batch tidak ditemukan");
    });
  });
});
