import { describe, expect, it } from "vitest";
import {
  buildOrderPaymentsCsv,
  buildPaymentWhatsAppMessage,
  buildRefundWhatsAppMessage,
  canApproveOrRejectOrderPayment,
  canCancelOrderPayment,
  canReviewOrderPayment,
  canUploadCustomerPaymentProof,
  computeOrderPaymentsSummary,
  escapeCsvCell,
  extractArrayPayload,
  mergeAndSortOrderPayments,
  normalizeBank,
  normalizeBankAccount,
  normalizeOrderPayment,
  normalizeOrderPaymentReversal,
  normalizeOrderPaymentType,
  resolvePaymentApprovalBadge,
  suggestNextOrderStatus,
  validateBankAccountInput,
  validateBankInput,
  validateOrderPaymentCreateInput,
  validateOrderPaymentReversalInput,
  validateOrderPaymentTypeInput,
  validatePartialPaymentInput,
  validatePaymentProofFile,
} from "@/lib/payment-utils";

describe("payment-utils", () => {
  it("normalizes bank, bank account, payment type, payment, and reversal objects flexibly", () => {
    expect(
      normalizeBank({ id: "b1", bank_name: "BCA", bank_code: "bca" })
    ).toMatchObject({ id: "b1", bank_name: "BCA", bank_code: "bca" });

    expect(
      normalizeBankAccount({
        id: "ba1",
        bank: { id: "b1", bank_name: "BCA", bank_code: "BCA" },
        account_name: "PT Flypick",
        account_number: "123456",
        is_active: true,
      })
    ).toMatchObject({
      id: "ba1",
      bank_id: "b1",
      bank_name: "BCA",
      account_name: "PT Flypick",
      account_number: "123456",
      is_active: true,
    });

    expect(
      normalizeOrderPaymentType({ id: "pt1", payment_type: "Pembayaran 1" })
    ).toMatchObject({ id: "pt1", payment_type: "Pembayaran 1" });

    expect(
      normalizeOrderPayment({
        id: "p1",
        order_id: "o1",
        payment_type: { id: "pt1", payment_type: "Pembayaran 1 (Barang)" },
        bank_account: {
          id: "ba1",
          account_name: "Flypick",
          account_number: "8888",
          bank: { bank_name: "BCA", bank_code: "BCA" },
        },
        order_payment_amount: 250000,
        order_payment_image: "https://cdn.example.com/proof.jpg",
        approval: "waiting_approval",
        order_payment_approval_note: "Cek mutasi",
      })
    ).toMatchObject({
      id: "p1",
      order_id: "o1",
      payment_type_label: "Pembayaran 1 (Barang)",
      bank_name: "BCA",
      account_name: "Flypick",
      account_number: "8888",
      amount: 250000,
      image_url: "https://cdn.example.com/proof.jpg",
      approval_status: "waiting_approval",
      approval_note: "Cek mutasi",
    });

    expect(
      normalizeOrderPaymentReversal({
        id: "r1",
        order_id: "o1",
        bank: { id: "b1", bank_name: "Mandiri" },
        bank_account_name: "Budi",
        bank_account_number: "999",
        amount: 50000,
        url_image: "https://cdn.example.com/refund.jpg",
      })
    ).toMatchObject({
      id: "r1",
      bank_id: "b1",
      bank_name: "Mandiri",
      bank_account_name: "Budi",
      amount: 50000,
    });
  });

  it("maps approval states and review eligibility accurately", () => {
    expect(resolvePaymentApprovalBadge("waiting_payment").tone).toBe("warning");
    expect(resolvePaymentApprovalBadge("waiting_approval").tone).toBe("info");
    expect(resolvePaymentApprovalBadge("approve").tone).toBe("success");
    expect(resolvePaymentApprovalBadge("reject").tone).toBe("danger");
    expect(resolvePaymentApprovalBadge("cancel").tone).toBe("neutral");

    expect(canReviewOrderPayment("waiting_payment")).toBe(true);
    expect(canReviewOrderPayment("waiting_approval")).toBe(true);
    expect(canReviewOrderPayment("approve")).toBe(false);
    expect(canReviewOrderPayment("reject")).toBe(false);
    expect(canReviewOrderPayment("cancel")).toBe(false);

    expect(canApproveOrRejectOrderPayment("waiting_payment")).toBe(false);
    expect(canApproveOrRejectOrderPayment("waiting_approval")).toBe(true);
    expect(canCancelOrderPayment("waiting_payment")).toBe(true);
    expect(canCancelOrderPayment("waiting_approval")).toBe(true);
    expect(canCancelOrderPayment("approve")).toBe(false);
    expect(canUploadCustomerPaymentProof("waiting_payment")).toBe(true);
    expect(canUploadCustomerPaymentProof("waiting_approval")).toBe(false);

    expect(
      validatePaymentProofFile({
        name: "bukti.jpg",
        type: "image/jpeg",
        size: 1024 * 500,
      }).ok
    ).toBe(true);
    expect(
      validatePaymentProofFile({
        name: "bukti.pdf",
        type: "application/pdf",
        size: 1024,
      }).ok
    ).toBe(false);
    expect(
      validatePaymentProofFile({
        name: "besar.png",
        type: "image/png",
        size: 6 * 1024 * 1024,
      }).ok
    ).toBe(false);

    expect(extractArrayPayload([{ id: "1" }])).toHaveLength(1);
    expect(extractArrayPayload({ items: [{ id: "1" }, { id: "2" }] })).toHaveLength(2);
    expect(extractArrayPayload({ data: [{ id: "1" }] })).toHaveLength(1);
    expect(extractArrayPayload(null)).toEqual([]);

    const merged = mergeAndSortOrderPayments([
      [
        {
          id: "p-old",
          order_id: "o1",
          amount: 10000,
          approval_status: "approve",
          created_at: "2026-12-23T10:00:00Z",
        },
      ],
      [
        {
          id: "p-old",
          order_id: "o1",
          amount: 10000,
          approval_status: "approve",
          created_at: "2026-12-23T10:00:00Z",
        },
        {
          id: "p-new",
          order_id: "o2",
          amount: 20000,
          approval_status: "waiting_payment",
          created_at: "2026-12-23T12:00:00Z",
        },
      ],
    ]);
    expect(merged.map((m) => m.id)).toEqual(["p-new", "p-old"]);

    expect(
      validatePartialPaymentInput({
        paymentId: "p1",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 100000,
      })
    ).toEqual({
      ok: true,
      receivedAmount: 100000,
      remainingAmount: 50000,
    });

    expect(
      validatePartialPaymentInput({
        paymentId: "p1",
        orderId: "o1",
        orderPaymentTypeId: "pt1",
        bankAccountId: "ba1",
        originalAmount: 150000,
        receivedAmount: 150000,
      }).ok
    ).toBe(false);

    const waTagih = buildPaymentWhatsAppMessage({
      orderCode: "FP-20261223-001",
      customerName: "Siti",
      payment: {
        id: "p1",
        order_id: "o1",
        payment_type_label: "DP Barang",
        bank_code: "BCA",
        account_number: "8001234567",
        account_name: "FP Store",
        amount: 100000,
        approval_status: "waiting_payment",
      },
      trackUrl: "https://flypick.id/track?code=FP-20261223-001",
    });
    expect(waTagih).toContain("FP-20261223-001");
    expect(waTagih).toContain("8001234567");
    expect(waTagih).toContain("https://flypick.id/track?code=FP-20261223-001");

    const waApprove = buildPaymentWhatsAppMessage({
      orderCode: "FP-20261223-001",
      customerName: "Siti",
      payment: {
        id: "p1",
        order_id: "o1",
        payment_type_label: "DP Barang",
        amount: 100000,
        approval_status: "approve",
      },
    });
    expect(waApprove).toContain("DISETUJUI / LUNAS");

    const waRefund = buildRefundWhatsAppMessage({
      orderCode: "FP-20261223-001",
      customerName: "Siti",
      reversal: {
        id: "r1",
        order_id: "o1",
        bank_code: "BRI",
        bank_account_name: "Siti",
        bank_account_number: "998877",
        amount: 25000,
        note: "Refund selisih",
      },
    });
    expect(waRefund).toContain("998877");
    expect(waRefund).toContain("Refund selisih");

    const nextStatus = suggestNextOrderStatus(
      [
        { code: "waiting", name: "Menunggu", sort_order: 1 },
        { code: "paid", name: "Lunas", sort_order: 2 },
        { code: "shipped", name: "Dikirim", sort_order: 3 },
      ],
      "waiting"
    );
    expect(nextStatus).toEqual({ code: "paid", name: "Lunas" });
    expect(
      suggestNextOrderStatus([{ code: "paid", name: "Lunas" }], "paid")
    ).toBeNull();

    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell("Normal, Text")).toBe('"Normal, Text"');

    const csv = buildOrderPaymentsCsv(
      [
        {
          id: "p1",
          order_id: "o1",
          order_code: "FP-20261223-001",
          payment_type_label: "DP Barang",
          bank_code: "BCA",
          account_number: "8001234567",
          account_name: "FP Store",
          amount: 100000,
          approval_status: "approve",
          approval_note: "Lunas, oke",
          created_at: "2026-12-23T10:00:00Z",
        },
      ],
      { batchTitle: "PO Batch #14" }
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("PO Batch #14");
    expect(csv).toContain("FP-20261223-001");
    expect(csv).toContain("Disetujui / Lunas");
    expect(csv).toContain('"Lunas, oke"');
  });

  it("computes payment summary totals and remaining due after refunds", () => {
    const summary = computeOrderPaymentsSummary(
      500000,
      [
        {
          id: "p1",
          order_id: "o1",
          amount: 300000,
          approval_status: "approve",
        },
        {
          id: "p2",
          order_id: "o1",
          amount: 200000,
          approval_status: "waiting_approval",
        },
        {
          id: "p3",
          order_id: "o1",
          amount: 100000,
          approval_status: "waiting_payment",
        },
        {
          id: "p4",
          order_id: "o1",
          amount: 50000,
          approval_status: "reject",
        },
      ],
      [
        {
          id: "r1",
          order_id: "o1",
          bank_account_name: "Budi",
          bank_account_number: "123",
          amount: 50000,
        },
      ]
    );

    expect(summary).toEqual({
      totalApprovedPaid: 300000,
      totalWaitingApproval: 200000,
      totalWaitingPayment: 100000,
      totalRefunded: 50000,
      netPaidAfterRefund: 250000,
      remainingDue: 250000,
    });
  });

  it("validates bank, account, type, payment, and reversal inputs", () => {
    expect(validateBankInput({ bank_name: "BCA", bank_code: "bca" })).toEqual({
      ok: true,
      payload: { bank_name: "BCA", bank_code: "BCA" },
    });
    expect(validateBankInput({ bank_name: "", bank_code: "BCA" }).ok).toBe(false);

    expect(
      validateBankAccountInput({
        bank_id: "b1",
        account_name: "Flypick",
        account_number: "1234",
        is_active: true,
      }).ok
    ).toBe(true);
    expect(
      validateBankAccountInput({
        bank_id: "",
        account_name: "Flypick",
        account_number: "1234",
      }).ok
    ).toBe(false);

    expect(
      validateOrderPaymentTypeInput({ payment_type: "Pembayaran 1" }).ok
    ).toBe(true);
    expect(validateOrderPaymentTypeInput({ payment_type: "  " }).ok).toBe(false);

    expect(
      validateOrderPaymentCreateInput({
        order_id: "o1",
        order_payment_type_id: "pt1",
        bank_account_id: "ba1",
        order_payment_amount: 150000,
      }).ok
    ).toBe(true);
    expect(
      validateOrderPaymentCreateInput({
        order_id: "o1",
        order_payment_type_id: "pt1",
        bank_account_id: "ba1",
        order_payment_amount: 0,
      }).ok
    ).toBe(false);

    expect(
      validateOrderPaymentReversalInput({
        order_id: "o1",
        bank_id: "b1",
        bank_account_name: "Budi",
        bank_account_number: "999",
        amount: 50000,
        url_image: "https://cdn.example.com/refund.jpg",
      }).ok
    ).toBe(true);
    expect(
      validateOrderPaymentReversalInput({
        order_id: "o1",
        bank_id: "b1",
        bank_account_name: "Budi",
        bank_account_number: "999",
        amount: 50000,
        url_image: "javascript:alert(1)",
      }).ok
    ).toBe(false);
  });
});
