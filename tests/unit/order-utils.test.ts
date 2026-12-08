import { describe, expect, it } from "vitest";
import type { OrderExternalOut, OrderItemOut } from "@/app/actions/orders";
import type { OrderStatusItem } from "@/app/actions/order-statuses";
import {
  calculateExternalRemainingMap,
  calculateItemRemainingMap,
  isSafeHttpUrl,
  resolveOrderStatusCode,
  resolveOrderStatusLabel,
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
});
