import { describe, expect, it } from "vitest";
import {
  buildTrackOrderUrl,
  computePublicOrderSummary,
  isValidOrderCode,
  isValidPhoneLast4,
  normalizeOrderCode,
  sanitizePhoneLast4,
  sanitizePublicOrderTrackData,
  type PublicOrderTrackData,
} from "@/lib/public-orders";

describe("public-orders helpers", () => {
  it("normalizes order code by trimming whitespace while preserving case", () => {
    expect(normalizeOrderCode("  OM-20261204-7a94fa53  ")).toBe(
      "OM-20261204-7a94fa53"
    );
    expect(normalizeOrderCode("aef60bbc-4fbe-4400-93c1-e76ae9f85f6c")).toBe(
      "aef60bbc-4fbe-4400-93c1-e76ae9f85f6c"
    );
  });

  it("sanitizes phone_last4 to at most 4 digits", () => {
    expect(sanitizePhoneLast4("0812-3456")).toBe("0812");
    expect(sanitizePhoneLast4("ab12cd34ef")).toBe("1234");
    expect(sanitizePhoneLast4("89")).toBe("89");
  });

  it("validates order codes and UUIDs properly", () => {
    expect(isValidOrderCode("OM-20261204-7a94fa53")).toBe(true);
    expect(isValidOrderCode("aef60bbc-4fbe-4400-93c1-e76ae9f85f6c")).toBe(true);
    expect(isValidOrderCode("  abc_123  ")).toBe(true);
    expect(isValidOrderCode("AB")).toBe(false);
    expect(isValidOrderCode("FP 2026")).toBe(false);
    expect(isValidOrderCode("FP@2026")).toBe(false);
  });

  it("validates phone_last4 properly", () => {
    expect(isValidPhoneLast4("1234")).toBe(true);
    expect(isValidPhoneLast4(" 0089 ")).toBe(true);
    expect(isValidPhoneLast4("123")).toBe(false);
    expect(isValidPhoneLast4("12345")).toBe(false);
    expect(isValidPhoneLast4("12a4")).toBe(false);
  });

  it("computes summary totals including reversals and explicit grand total", () => {
    const sample: PublicOrderTrackData = {
      code: "FP-2026-001",
      total_amount: 325000,
      created_at: "2026-04-01T10:00:00Z",
      items: [
        {
          id: "i1",
          name: "Matcha Ceremonial",
          qty: 2,
          unit_price: 150000,
          subtotal: 300000,
          line_type: "item",
        },
        {
          id: "i2",
          name: "Matcha Ceremonial (Reversal)",
          qty: -1,
          unit_price: 150000,
          subtotal: -150000,
          line_type: "reversal",
        },
        {
          id: "i3",
          name: "KitKat Uji",
          qty: 2,
          unit_price: 62500,
          line_type: "item",
        },
      ],
      external_costs: [
        { id: "e1", deskripsi: "Ongkir JNE", price: 50000, line_type: "cost" },
      ],
    };

    const summary = computePublicOrderSummary(sample);
    expect(summary.itemsTotal).toBe(275000);
    expect(summary.externalsTotal).toBe(50000);
    expect(summary.grandTotal).toBe(325000);
  });

  it("falls back to items + externals when total_amount is missing", () => {
    const sample = {
      code: "FP-2026-002",
      total_amount: undefined as unknown as number,
      created_at: "2026-04-01T10:00:00Z",
      items: [{ id: "i1", name: "Item A", qty: 3, unit_price: 20000 }],
      external_costs: [{ id: "e1", deskripsi: "Packing", price: 15000 }],
    };

    const summary = computePublicOrderSummary(sample);
    expect(summary.itemsTotal).toBe(60000);
    expect(summary.externalsTotal).toBe(15000);
    expect(summary.grandTotal).toBe(75000);
  });

  it("builds shareable tracking URL preserving exact order code case", () => {
    expect(
      buildTrackOrderUrl("  OM-20261204-7a94fa53 ", "https://flypick.id/")
    ).toBe("https://flypick.id/track?code=OM-20261204-7a94fa53");
  });

  it("strips internal admin/UUID fields when sanitizing public order response", () => {
    const raw = {
      id: "aef60bbc-4fbe-4400-93c1-e76ae9f85f6c",
      code: "OM-20261204-7a94fa53",
      batch_id: "15adcea4-f162-4e79-a11d-ecca2170c4c4",
      batch_title: "PO Batch #14",
      customer_name: "Fajar Nugroho",
      customer_phone: "081234566780",
      pic_id: "3a1ce236-c99d-4a89-ba67-006a9c76f4c7",
      pic_name: "Alila",
      current_status_code: "pending",
      current_status_name: "Menunggu",
      total_amount: 165000,
      is_voided: false,
      created_at: "2026-12-04T08:34:41Z",
      items: [
        {
          id: "i1",
          name: "Kemeja",
          qty: 1,
          unit_price: 165000,
          line_type: "item",
        },
      ],
      external_costs: [],
      status_events: [
        {
          id: 9,
          status_name: "Menunggu",
          actor_id: "abfeb4be-b8ed-4d48-b66d-be9598ad15f0",
          actor_name: "Aldi",
          actor_email: "aldi@flypick.id",
          at: "2026-12-04T08:34:42Z",
        },
      ],
      payments: [
        {
          id: "pay-1",
          order_id: "8b725128-9222-4ee2-a0a8-a8926be003f4",
          payment_type: { payment_type: "DP Barang" },
          bank_account: {
            bank: { bank_name: "BCA", bank_code: "BCA" },
            account_name: "PT Flypick",
            account_number: "1234567890",
          },
          order_payment_amount: 100000,
          approval_status: "approve",
        } as unknown as Record<string, unknown>,
      ],
      payment_reversals: [
        {
          id: "rev-1",
          order_id: "8b725128-9222-4ee2-a0a8-a8926be003f4",
          bank: { bank_name: "BRI", bank_code: "BRI" },
          bank_account_name: "Budi",
          bank_account_number: "99887766",
          amount: 25000,
          url_image: "https://example.com/refund.jpg",
          note: "Refund selisih ongkir",
        } as unknown as Record<string, unknown>,
      ],
    } as unknown as PublicOrderTrackData;

    const clean = sanitizePublicOrderTrackData(raw) as unknown as Record<
      string,
      unknown
    >;

    expect(clean.code).toBe("OM-20261204-7a94fa53");
    expect(clean.batch_title).toBe("PO Batch #14");
    expect(clean.pic_name).toBeUndefined();
    expect(clean.id).toBeUndefined();
    expect(clean.batch_id).toBeUndefined();
    expect(clean.pic_id).toBeUndefined();
    expect(clean.customer_phone).toBeUndefined();

    const firstEvent = (
      clean.status_events as Array<Record<string, unknown>>
    )[0];
    expect(firstEvent.status_name).toBe("Menunggu");
    expect(firstEvent.actor_id).toBeUndefined();
    expect(firstEvent.actor_name).toBeUndefined();
    expect(firstEvent.actor_email).toBeUndefined();

    const firstPay = (clean.payments as Array<Record<string, unknown>>)[0];
    expect(firstPay.amount).toBe(100000);
    expect(firstPay.payment_type_label).toBe("DP Barang");
    expect(firstPay.account_number).toBe("1234567890");
    expect(firstPay.approval_status).toBe("approve");

    const firstRev = (
      clean.payment_reversals as Array<Record<string, unknown>>
    )[0];
    expect(firstRev.amount).toBe(25000);
    expect(firstRev.bank_code).toBe("BRI");
    expect(firstRev.bank_account_name).toBe("Budi");
  });
});
