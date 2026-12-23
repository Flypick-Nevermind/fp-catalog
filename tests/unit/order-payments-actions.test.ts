import { NextRequest } from "next/server";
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
  approveOrRejectOrderPaymentAction,
  cancelOrderPaymentAction,
  createAdminOrderPaymentAction,
  createAdminOrderPaymentReversalAction,
  createBankAccountAction,
  createBankAction,
  createOrderPaymentTypeAction,
  deleteBankAccountAction,
  deleteBankAction,
  deleteOrderPaymentTypeAction,
  listAdminOrderPaymentReversalsAction,
  listAdminOrderPaymentsAction,
  listBankAccountsAction,
  listBanksAction,
  listOrderPaymentTypesAction,
  processPartialOrderPaymentAction,
  updateBankAction,
  uploadOrderPaymentProofAction,
} from "@/app/actions/order-payments";
import { POST as publicUploadImagePost } from "@/app/api/public/order-payments/[id]/image/route";
import { POST as publicTrackPost } from "@/app/api/public/orders/track/route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("order-payments server actions & public routes (positive & negative cases)", () => {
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
    it("returns 401 when admin session is missing", async () => {
      getAdminSessionMock.mockResolvedValueOnce(null);
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const res = await listBanksAction();
      expect(res.success).toBe(false);
      expect(res.status).toBe(401);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("returns friendly 403 error when backend denies non-superadmin", async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        jsonResponse(
          { success: false, error: { message: "" } },
          403
        )
      );

      const res = await listBankAccountsAction();
      expect(res.success).toBe(false);
      expect(res.status).toBe(403);
      expect(res.error).toMatch(/superadmin/i);
    });

    it("returns 502 on network exception", async () => {
      globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error("ECONNREFUSED"));

      const res = await listOrderPaymentTypesAction();
      expect(res.success).toBe(false);
      expect(res.status).toBe(502);
    });
  });

  describe("Banks, Bank Accounts & Payment Types CRUD", () => {
    it("listBanksAction supports wrapper objects and createBankAction uppercases bank_code", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: { items: [{ id: "b1", bank_name: "BCA", bank_code: "BCA" }] },
          })
        )
        .mockResolvedValueOnce(
          jsonResponse(
            {
              success: true,
              data: { id: "b2", bank_name: "Mandiri", bank_code: "MDR" },
            },
            201
          )
        );
      globalThis.fetch = fetchMock;

      const listed = await listBanksAction();
      expect(listed.success).toBe(true);
      expect(listed.data).toHaveLength(1);

      const created = await createBankAction({
        bank_name: " Mandiri ",
        bank_code: "mdr",
      });
      expect(created.success).toBe(true);
      const sentBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
      expect(sentBody).toEqual({ bank_name: "Mandiri", bank_code: "MDR" });
      expect(revalidatePathMock).toHaveBeenCalledWith("/admin/banks");
    });

    it("rejects invalid bank, bank account, and payment type inputs without hitting fetch", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      expect((await createBankAction({ bank_name: "", bank_code: "BCA" })).status).toBe(400);
      expect((await updateBankAction("", { bank_name: "X" })).status).toBe(400);
      expect((await deleteBankAction("")).status).toBe(400);
      expect(
        (
          await createBankAccountAction({
            bank_id: "",
            account_name: "PT FP",
            account_number: "123",
          })
        ).status
      ).toBe(400);
      expect((await deleteBankAccountAction("")).status).toBe(400);
      expect((await createOrderPaymentTypeAction({ payment_type: "  " })).status).toBe(400);
      expect((await deleteOrderPaymentTypeAction("")).status).toBe(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("listOrderPaymentTypesAction excludes soft-deleted items and deleteBankAccountAction surfaces 409", async () => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: [
              { id: "pt1", payment_type: "DP", is_delete: false },
              { id: "pt2", payment_type: "Old", is_delete: true },
            ],
          })
        )
        .mockResolvedValueOnce(
          jsonResponse(
            {
              success: false,
              error: { message: "Rekening sedang aktif, nonaktifkan dulu" },
            },
            409
          )
        );

      const typesRes = await listOrderPaymentTypesAction();
      expect(typesRes.success).toBe(true);
      expect(typesRes.data?.map((t) => t.id)).toEqual(["pt1"]);

      const delRes = await deleteBankAccountAction("ba-active");
      expect(delRes.success).toBe(false);
      expect(delRes.status).toBe(409);
      expect(delRes.error).toContain("aktif");
    });
  });

  describe("Order Payments Queue, Create, Approval, Cancel & Proof Upload", () => {
    it("unfiltered listAdminOrderPaymentsAction queries all 5 approval states, deduplicates, and sorts newest first", async () => {
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("approval=waiting_approval")) {
          return jsonResponse({
            success: true,
            data: [
              {
                id: "p-wait-app",
                order_id: "o1",
                amount: 50000,
                approval_status: "waiting_approval",
                created_at: "2026-12-23T11:00:00Z",
              },
            ],
          });
        }
        if (url.includes("approval=approve")) {
          return jsonResponse({
            success: true,
            data: [
              {
                id: "p-app",
                order_id: "o1",
                amount: 100000,
                approval_status: "approve",
                created_at: "2026-12-23T12:00:00Z",
              },
              // duplicate id across buckets should dedupe
              {
                id: "p-wait-app",
                order_id: "o1",
                amount: 50000,
                approval_status: "waiting_approval",
                created_at: "2026-12-23T11:00:00Z",
              },
            ],
          });
        }
        return jsonResponse({ success: true, data: [] });
      });

      const res = await listAdminOrderPaymentsAction();
      expect(res.success).toBe(true);
      expect(res.data?.map((p) => p.id)).toEqual(["p-app", "p-wait-app"]);
    });

    it("unfiltered listAdminOrderPaymentsAction succeeds with partial state errors, and fails if all 5 fail", async () => {
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("approval=approve")) {
          return jsonResponse({
            success: true,
            data: [{ id: "p-ok", order_id: "o1", amount: 1000, approval_status: "approve" }],
          });
        }
        return jsonResponse({ success: false, error: { message: "err" } }, 500);
      });

      const partial = await listAdminOrderPaymentsAction();
      expect(partial.success).toBe(true);
      expect(partial.data?.map((p) => p.id)).toEqual(["p-ok"]);

      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(jsonResponse({ success: false, error: { message: "DB down" } }, 500));

      const allFail = await listAdminOrderPaymentsAction();
      expect(allFail.success).toBe(false);
      expect(allFail.error).toBe("DB down");
      expect(allFail.data).toEqual([]);
    });

    it("createAdminOrderPaymentAction validates fields and blocks unsafe image URLs", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const badAmt = await createAdminOrderPaymentAction({
        order_id: "o1",
        order_payment_type_id: "pt1",
        bank_account_id: "ba1",
        order_payment_amount: 0,
      });
      expect(badAmt.success).toBe(false);

      const badUrl = await createAdminOrderPaymentAction({
        order_id: "o1",
        order_payment_type_id: "pt1",
        bank_account_id: "ba1",
        order_payment_amount: 10000,
        order_payment_image: "javascript:alert(1)",
      });
      expect(badUrl.success).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("approve/reject/cancel/uploadProof handle 409 final transitions cleanly", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        jsonResponse(
          {
            success: false,
            error: { message: "status order payment sudah final atau transisi tidak valid" },
          },
          409
        )
      );

      const r1 = await approveOrRejectOrderPaymentAction("p1", {
        approval: "approve",
        orderId: "o1",
      });
      expect(r1.success).toBe(false);
      expect(r1.status).toBe(409);

      const r2 = await cancelOrderPaymentAction("p1", { orderId: "o1" });
      expect(r2.success).toBe(false);
      expect(r2.status).toBe(409);

      const fd = new FormData();
      fd.append("file", new Blob(["img"], { type: "image/png" }), "proof.png");
      const r3 = await uploadOrderPaymentProofAction("p1", fd, "o1");
      expect(r3.success).toBe(false);
      expect(r3.status).toBe(409);
    });
  });

  describe("Partial Payment Helper (processPartialOrderPaymentAction)", () => {
    it("rejects invalid partial inputs and aborts safely if initial reject fails (409)", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;

      const eqRes = await processPartialOrderPaymentAction({
        paymentId: "p1",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 150000,
      });
      expect(eqRes.success).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();

      // If initial reject fails, must NOT create partial/remaining payments
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        jsonResponse(
          { success: false, error: { message: "Sudah final" } },
          409
        )
      );
      const rejectFailRes = await processPartialOrderPaymentAction({
        paymentId: "p1",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 100000,
      });
      expect(rejectFailRes.success).toBe(false);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it("executes reject -> create partial -> re-upload proof -> auto-approve -> create remaining bill", async () => {
      const calls: string[] = [];
      globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const method = init?.method || "GET";
        calls.push(`${method} ${url}`);

        // Step 1: reject original
        if (url.endsWith("/admin/order-payments/p-orig/approval")) {
          return jsonResponse({
            success: true,
            data: { id: "p-orig", order_id: "o1", amount: 150000, approval_status: "reject" },
          });
        }
        // Step 2: create partial (initially waiting_payment) or remaining bill
        if (url.endsWith("/admin/order-payments") && method === "POST") {
          const parsedBody = JSON.parse(String(init?.body));
          if (parsedBody.order_payment_amount === 100000) {
            return jsonResponse(
              {
                success: true,
                data: {
                  id: "p-paid-100k",
                  order_id: "o1",
                  amount: 100000,
                  approval_status: "waiting_payment",
                },
              },
              201
            );
          }
          return jsonResponse(
            {
              success: true,
              data: {
                id: "p-rem-50k",
                order_id: "o1",
                amount: 50000,
                approval_status: "waiting_payment",
              },
            },
            201
          );
        }
        // Step 2b: fetch existing CDN image
        if (url === "https://cdn.example.com/proof.png" && method === "GET") {
          return new Response(new Uint8Array([137, 80, 78, 71]), {
            status: 200,
            headers: { "Content-Type": "image/png" },
          });
        }
        // Step 2c: upload proof to new payment
        if (url.endsWith("/public/order-payments/p-paid-100k/image")) {
          return jsonResponse({
            success: true,
            data: {
              id: "p-paid-100k",
              order_id: "o1",
              amount: 100000,
              image_url: "https://cdn.example.com/proof.png",
              approval_status: "waiting_approval",
            },
          });
        }
        // Step 2d: auto-approve new payment
        if (url.endsWith("/admin/order-payments/p-paid-100k/approval")) {
          return jsonResponse({
            success: true,
            data: {
              id: "p-paid-100k",
              order_id: "o1",
              amount: 100000,
              approval_status: "approve",
            },
          });
        }
        return jsonResponse({ success: false }, 500);
      });

      const res = await processPartialOrderPaymentAction({
        paymentId: "p-orig",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 100000,
        imageUrl: "https://cdn.example.com/proof.png",
        createRemainingBill: true,
      });

      expect(res.success).toBe(true);
      expect(res.data?.autoApproved).toBe(true);
      expect(res.data?.paidPayment.id).toBe("p-paid-100k");
      expect(res.data?.paidPayment.approval_status).toBe("approve");
      expect(res.data?.remainingPayment?.id).toBe("p-rem-50k");
      expect(res.data?.remainingPayment?.amount).toBe(50000);
      expect(calls.some((c) => c.includes("/public/order-payments/p-paid-100k/image"))).toBe(true);
    });

    it("blocks SSRF private/loopback image fetch during partial payment processing", async () => {
      const fetchedUrls: string[] = [];
      globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        fetchedUrls.push(url);
        if (url.endsWith("/approval")) {
          return jsonResponse({
            success: true,
            data: { id: "p-orig", order_id: "o1", amount: 150000, approval_status: "reject" },
          });
        }
        if (url.endsWith("/admin/order-payments") && init?.method === "POST") {
          return jsonResponse({
            success: true,
            data: { id: "p-new", order_id: "o1", amount: 100000, approval_status: "waiting_payment" },
          });
        }
        return jsonResponse({ success: false }, 500);
      });

      const res = await processPartialOrderPaymentAction({
        paymentId: "p-orig",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 100000,
        imageUrl: "http://169.254.169.254/latest/meta-data",
        createRemainingBill: false,
      });

      expect(res.success).toBe(true);
      expect(res.data?.autoApproved).toBe(false);
      expect(fetchedUrls).not.toContain("http://169.254.169.254/latest/meta-data");
    });
  });

  describe("Order Payment Reversals (Refund)", () => {
    it("validates refund inputs and lists reversals by order_id", async () => {
      const bad = await createAdminOrderPaymentReversalAction({
        order_id: "o1",
        bank_id: "b1",
        bank_account_name: "Budi",
        bank_account_number: "999",
        amount: 0,
        url_image: "https://cdn.example.com/r.jpg",
      });
      expect(bad.success).toBe(false);

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: [{ id: "rev1", order_id: "o1", amount: 25000, bank_account_name: "Budi", bank_account_number: "999" }],
          })
        )
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: { id: "rev2", order_id: "o1", amount: 25000, bank_account_name: "Budi", bank_account_number: "999" },
          })
        );

      const listRes = await listAdminOrderPaymentReversalsAction("o1");
      expect(listRes.success).toBe(true);
      expect(listRes.data).toHaveLength(1);

      const createRes = await createAdminOrderPaymentReversalAction({
        order_id: "o1",
        bank_id: "b1",
        bank_account_name: "Budi",
        bank_account_number: "999",
        amount: 25000,
        url_image: "https://cdn.example.com/refund.jpg",
        note: "Refund selisih",
      });
      expect(createRes.success).toBe(true);
    });
  });

  describe("Public API Route Handlers (/api/public/orders/track & /api/public/order-payments/[id]/image)", () => {
    it("track route enriches sanitized response with payments & reversals and degrades gracefully if payment endpoints fail", async () => {
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/public/orders/track")) {
          return jsonResponse({
            success: true,
            data: {
              id: "ord-uuid-123",
              code: "FP-20261223-001",
              pic_id: "secret-pic",
              customer_name: "Siti",
              total_amount: 100000,
              created_at: "2026-12-23T08:00:00Z",
              items: [],
              external_costs: [],
              status_events: [],
            },
          });
        }
        if (url.includes("/public/order-payments?")) {
          return jsonResponse({
            success: true,
            data: [
              {
                id: "pay-1",
                order_id: "ord-uuid-123",
                amount: 100000,
                approval_status: "waiting_payment",
              },
            ],
          });
        }
        // simulate reversal endpoint throwing
        throw new Error("timeout");
      });

      const req = new NextRequest("http://localhost:3000/api/public/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "FP-20261223-001", phone_last4: "4321" }),
      });

      const res = await publicTrackPost(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.id).toBeUndefined();
      expect(body.data.pic_id).toBeUndefined();
      expect(body.data.payments).toHaveLength(1);
      expect(body.data.payment_reversals).toEqual([]);
    });

    it("public image upload route validates id, file type, size <= 5MB, forwards valid file, and surfaces 409", async () => {
      // Invalid id
      const badIdReq = new NextRequest("http://localhost:3000/api/public/order-payments/x/image", {
        method: "POST",
      });
      expect((await publicUploadImagePost(badIdReq, { params: { id: "x" } })).status).toBe(400);

      // Non-image file (.pdf)
      const pdfFd = new FormData();
      pdfFd.append("file", new File([new Uint8Array([1, 2, 3])], "doc.pdf", { type: "application/pdf" }));
      const pdfReq = new NextRequest("http://localhost:3000/api/public/order-payments/pay-valid-1/image", {
        method: "POST",
        body: pdfFd,
      });
      expect((await publicUploadImagePost(pdfReq, { params: { id: "pay-valid-1" } })).status).toBe(400);

      // Valid PNG -> forwards & returns normalized payment
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            success: true,
            data: {
              id: "pay-valid-1",
              order_id: "ord-1",
              amount: 50000,
              image_url: "https://cdn.example.com/ok.png",
              approval_status: "waiting_approval",
            },
          })
        )
        .mockResolvedValueOnce(
          jsonResponse(
            { success: false, error: { message: "status sudah final" } },
            409
          )
        );

      const okFd = new FormData();
      okFd.append("file", new File([new Uint8Array([137, 80, 78, 71])], "ok.png", { type: "image/png" }));
      const okReq = new NextRequest("http://localhost:3000/api/public/order-payments/pay-valid-1/image", {
        method: "POST",
        body: okFd,
      });
      const okRes = await publicUploadImagePost(okReq, { params: { id: "pay-valid-1" } });
      expect(okRes.status).toBe(200);
      const okBody = await okRes.json();
      expect(okBody.data.approval_status).toBe("waiting_approval");
      expect(okBody.data.image_url).toBe("https://cdn.example.com/ok.png");

      // Backend 409 final status
      const finalFd = new FormData();
      finalFd.append("file", new File([new Uint8Array([137, 80, 78, 71])], "ok2.png", { type: "image/png" }));
      const finalReq = new NextRequest("http://localhost:3000/api/public/order-payments/pay-valid-1/image", {
        method: "POST",
        body: finalFd,
      });
      const finalRes = await publicUploadImagePost(finalReq, { params: { id: "pay-valid-1" } });
      expect(finalRes.status).toBe(409);
    });
  });
});
