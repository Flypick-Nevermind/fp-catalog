import { describe, expect, it } from "vitest";
import type { OrderExternalOut, OrderItemOut } from "@/app/actions/orders";
import type { OrderStatusItem } from "@/app/actions/order-statuses";
import {
  buildCatalogProductUrl,
  buildOrderWhatsAppSummary,
  calculateExternalRemainingMap,
  calculateItemRemainingMap,
  calculateOrderItemsYuanTotal,
  estimateIdrFromYuan,
  EXTERNAL_COST_PRESETS,
  formatCNY,
  groupLinesWithReversals,
  isSafeHttpUrl,
  resolveOrderItemSourceInfo,
  resolveOrderStatusCode,
  resolveOrderStatusLabel,
  validateAndBuildOrderItemPayload,
} from "@/lib/order-utils";

const STATUSES: OrderStatusItem[] = [
  { id: "st-1", code: "pending", name: "Menunggu DP", sort_order: 1, is_default: true },
  { id: "st-2", code: "dp_paid", name: "DP Terbayar", sort_order: 2 },
  { id: "st-3", code: "shipped", name: "Dikirim", sort_order: 3 },
];

describe("order-utils", () => {
  describe("resolveOrderStatusLabel", () => {
    it("prefers explicit current_status_name or status_name when available", () => {
      expect(
        resolveOrderStatusLabel(
          { current_status_name: "Menunggu", current_status_code: "pending" },
          STATUSES
        )
      ).toBe("Menunggu");
      expect(
        resolveOrderStatusLabel(
          { status_name: "Custom Label", status_code: "pending" },
          STATUSES
        )
      ).toBe("Custom Label");
    });

    it("resolves label via current_status_code, status_code, current_status, status, or current_status_id", () => {
      expect(
        resolveOrderStatusLabel({ current_status_code: "shipped" }, STATUSES)
      ).toBe("Dikirim");
      expect(resolveOrderStatusLabel({ status_code: "dp_paid" }, STATUSES)).toBe(
        "DP Terbayar"
      );
      expect(resolveOrderStatusLabel({ current_status: "shipped" }, STATUSES)).toBe(
        "Dikirim"
      );
      expect(resolveOrderStatusLabel({ current_status_id: "st-2" }, STATUSES)).toBe(
        "DP Terbayar"
      );
      expect(resolveOrderStatusLabel({ status: "archived_old" }, STATUSES)).toBe(
        "archived_old"
      );
      expect(resolveOrderStatusLabel({}, STATUSES)).toBe("-");
    });
  });

  describe("resolveOrderStatusCode", () => {
    it("resolves matching code from current_status_code, status_code, or current_status_id", () => {
      expect(
        resolveOrderStatusCode({ current_status_code: "shipped" }, STATUSES)
      ).toBe("shipped");
      expect(resolveOrderStatusCode({ status_code: "dp_paid" }, STATUSES)).toBe(
        "dp_paid"
      );
      expect(resolveOrderStatusCode({ current_status_id: "st-3" }, STATUSES)).toBe(
        "shipped"
      );
    });

    it("falls back to first available status code when unknown or empty", () => {
      expect(resolveOrderStatusCode({}, STATUSES)).toBe("pending");
      expect(resolveOrderStatusCode({ status_code: "deleted_status" }, STATUSES)).toBe(
        "pending"
      );
      expect(resolveOrderStatusCode({}, [])).toBe("");
    });
  });

  describe("calculateItemRemainingMap", () => {
    it("subtracts reversal qty whether backend sends negative or positive reversal values", () => {
      const items: OrderItemOut[] = [
        { id: "i-1", name: "Sepatu", qty: 5, unit_price: 100000, line_type: "item" },
        {
          id: "i-2",
          name: "Sepatu",
          qty: -2,
          unit_price: 100000,
          line_type: "reversal",
          reverses_item_id: "i-1",
        },
        {
          id: "i-3",
          name: "Sepatu",
          qty: 1,
          unit_price: 100000,
          line_type: "reversal",
          reverses_item_id: "i-1",
        },
      ];

      const map = calculateItemRemainingMap(items);
      expect(map.get("i-1")).toBe(2);
    });

    it("clamps over-reversed items to 0", () => {
      const items: OrderItemOut[] = [
        { id: "i-1", name: "Tas", qty: 1, unit_price: 50000, line_type: "item" },
        {
          id: "i-2",
          name: "Tas",
          qty: -3,
          unit_price: 50000,
          line_type: "reversal",
          reverses_item_id: "i-1",
        },
      ];

      expect(calculateItemRemainingMap(items).get("i-1")).toBe(0);
    });
  });

  describe("calculateExternalRemainingMap", () => {
    it("subtracts reversal nominal whether backend sends negative or positive values", () => {
      const externals: OrderExternalOut[] = [
        { id: "e-1", deskripsi: "Ongkir", price: 50000, line_type: "cost" },
        {
          id: "e-2",
          deskripsi: "Ongkir",
          price: -20000,
          line_type: "reversal",
          reverses_line_id: "e-1",
        },
        {
          id: "e-3",
          deskripsi: "Ongkir",
          price: 10000,
          line_type: "reversal",
          reverses_line_id: "e-1",
        },
      ];

      const map = calculateExternalRemainingMap(externals);
      expect(map.get("e-1")).toBe(20000);
    });
  });

  describe("isSafeHttpUrl", () => {
    it("allows only http and https URLs", () => {
      expect(isSafeHttpUrl("https://tokopedia.com/item/1")).toBe(true);
      expect(isSafeHttpUrl("http://example.com")).toBe(true);
      expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeHttpUrl("data:text/html,<script>")).toBe(false);
      expect(isSafeHttpUrl("not-a-url")).toBe(false);
      expect(isSafeHttpUrl(null)).toBe(false);
    });
  });

  describe("order yuan helpers & payload validation", () => {
    it("estimates IDR cleanly from yuan and active rate", () => {
      expect(estimateIdrFromYuan(100, 2850)).toBe(285000);
      expect(estimateIdrFromYuan(12.34, 2850)).toBe(35169);
      expect(estimateIdrFromYuan(0, 2850)).toBe(0);
      expect(estimateIdrFromYuan(100, null)).toBe(0);
    });

    it("formats CNY values and catalog URLs", () => {
      expect(formatCNY(100)).toBe("¥100");
      expect(formatCNY(12.5)).toBe("¥12,5");
      expect(buildCatalogProductUrl("squishy-panda", "https://flypick.id")).toBe(
        "https://flypick.id/product/squishy-panda"
      );
      expect(
        buildCatalogProductUrl("squishy-panda", "https://flypick.id/", "var-2")
      ).toBe("https://flypick.id/product/squishy-panda?variant=var-2");
    });

    it("builds CNY mode payload without unit_price and IDR mode payload without yuan_price", () => {
      const cnyRes = validateAndBuildOrderItemPayload({
        name: "Request Taobao",
        qty: 2,
        pricing_mode: "cny",
        yuan_price: 45.556,
        link: "https://item.taobao.com/item.htm?id=1",
      });
      expect(cnyRes).toEqual({
        ok: true,
        payload: {
          name: "Request Taobao",
          qty: 2,
          yuan_price: 45.56,
          link: "https://item.taobao.com/item.htm?id=1",
        },
      });

      const idrRes = validateAndBuildOrderItemPayload({
        name: "Produk Katalog",
        qty: 1,
        pricing_mode: "idr",
        unit_price: 75000,
        yuan_price: 99,
        link: "https://flypick.id/product/produk-katalog",
      });
      expect(idrRes).toEqual({
        ok: true,
        payload: {
          name: "Produk Katalog",
          qty: 1,
          unit_price: 75000,
          link: "https://flypick.id/product/produk-katalog",
        },
      });
    });

    it("rejects invalid CNY or negative IDR prices", () => {
      expect(
        validateAndBuildOrderItemPayload({
          name: "X",
          qty: 1,
          pricing_mode: "cny",
          yuan_price: 0,
        }).ok
      ).toBe(false);
      expect(
        validateAndBuildOrderItemPayload({
          name: "X",
          qty: 1,
          pricing_mode: "idr",
          unit_price: -100,
        }).ok
      ).toBe(false);
    });

    it("computes net total yuan from OrderItemOut including reversals and null for IDR-only", () => {
      expect(
        calculateOrderItemsYuanTotal([
          { id: "1", name: "Katalog", qty: 2, unit_price: 50000, yuan_price: null },
        ])
      ).toBeNull();

      expect(
        calculateOrderItemsYuanTotal([
          { id: "1", name: "Taobao", qty: 3, unit_price: 285000, yuan_price: 100, yuan_rate: 2850 },
          { id: "2", name: "Katalog", qty: 1, unit_price: 50000, yuan_price: null },
          {
            id: "3",
            name: "Taobao",
            qty: -1,
            unit_price: 285000,
            yuan_price: 100,
            line_type: "reversal",
            reverses_item_id: "1",
          },
        ])
      ).toBe(200);
    });

    it("resolves source badge labels for catalog, Taobao/PDD/1688, CNY fallback, and manual IDR", () => {
      expect(
        resolveOrderItemSourceInfo({
          link: "https://flypick.id/product/squishy-panda?variant=v1",
          yuan_price: null,
        })
      ).toEqual({
        kind: "catalog",
        badgeLabel: "Katalog Flypick",
        linkLabel: "Lihat Produk Katalog",
      });

      expect(
        resolveOrderItemSourceInfo({
          link: "https://item.taobao.com/item.htm?id=123",
          yuan_price: 55,
        })
      ).toEqual({
        kind: "external_request",
        badgeLabel: "Request Taobao",
        linkLabel: "Buka Link Taobao",
      });

      expect(
        resolveOrderItemSourceInfo({
          link: "https://mobile.yangkeduo.com/goods.html?goods_id=1",
          yuan_price: 20,
        })
      ).toEqual({
        kind: "external_request",
        badgeLabel: "Request PDD",
        linkLabel: "Buka Link PDD",
      });

      expect(
        resolveOrderItemSourceInfo({
          link: "https://detail.1688.com/offer/1.html",
          yuan_price: 12,
        })
      ).toEqual({
        kind: "external_request",
        badgeLabel: "Request 1688",
        linkLabel: "Buka Link 1688",
      });

      expect(
        resolveOrderItemSourceInfo({ link: null, yuan_price: 88 })
      ).toEqual({
        kind: "external_request",
        badgeLabel: "Request Luar (CNY)",
        linkLabel: "Link Referensi",
      });

      expect(
        resolveOrderItemSourceInfo({ link: null, yuan_price: null })
      ).toEqual({
        kind: "manual_idr",
        badgeLabel: "Manual IDR",
        linkLabel: "Link Referensi",
      });
    });

    it("formats WhatsApp billing breakdown for Payment 1 (items) and Payment 2 (shipping)", () => {
      expect(EXTERNAL_COST_PRESETS).toEqual([
        "Ongkir China - Indonesia",
        "Packing Tambahan",
      ]);

      const withoutShipping = buildOrderWhatsAppSummary(
        {
          code: "OM-001",
          customer_name: "Budi",
          batch_title: "Batch #14",
          total_amount: 285000,
          items: [
            {
              id: "i1",
              name: "Squishy Bunny",
              qty: 1,
              unit_price: 285000,
              yuan_price: 100,
              yuan_rate: 2850,
            },
          ],
          external_costs: [],
        },
        "https://flypick.id/track?code=OM-001"
      );

      expect(withoutShipping).toContain("Pembayaran 1 — Rincian Barang");
      expect(withoutShipping).toContain("Subtotal Pembayaran 1 (Barang)");
      expect(withoutShipping).toContain("Pembayaran 2 — Ongkir China–Indonesia & Tambahan");
      expect(withoutShipping).toContain("Menunggu info berat / ongkir");
      expect(withoutShipping).toContain("https://flypick.id/track?code=OM-001");
      expect(withoutShipping).not.toContain("¥100");

      const withShipping = buildOrderWhatsAppSummary({
        code: "OM-002",
        customer_name: "Sari",
        total_amount: 350000,
        items: [{ id: "i1", name: "Tas", qty: 1, unit_price: 250000 }],
        external_costs: [
          { id: "e1", deskripsi: "Ongkir China - Indonesia", price: 80000 },
          { id: "e2", deskripsi: "Packing Tambahan", price: 20000 },
        ],
      });

      expect(withShipping).toContain("Ongkir China - Indonesia");
      expect(withShipping).toContain("Subtotal Pembayaran 2 (Ongkir)");
      expect(withShipping).toContain("Total Keseluruhan");
    });

    it("groups reversals directly beneath their original item row with row numbers", () => {
      const grouped = groupLinesWithReversals(
        [
          { id: "i1", name: "Squishy Bunny", qty: 5, line_type: "item" },
          { id: "i2", name: "Tas Canvas", qty: 1, line_type: "item" },
          {
            id: "i3",
            name: "Squishy Bunny",
            qty: -2,
            line_type: "reversal",
            reverses_item_id: "i1",
          },
        ],
        {
          getSignedAmount: (row) => row.qty,
          getTargetId: (row) => row.reverses_item_id,
        }
      );

      expect(grouped.map((g) => g.row.id)).toEqual(["i1", "i3", "i2"]);
      expect(grouped[0]).toMatchObject({
        isReversal: false,
        isGroupedChild: false,
        originalRowNumber: 1,
        reversedTotal: 2,
      });
      expect(grouped[1]).toMatchObject({
        isReversal: true,
        isGroupedChild: true,
        originalRowNumber: 1,
        targetLabel: "Koreksi untuk #1 · Squishy Bunny",
      });
      expect(grouped[2]).toMatchObject({
        isReversal: false,
        isGroupedChild: false,
        originalRowNumber: 2,
        reversedTotal: 0,
      });
    });
  });
});
