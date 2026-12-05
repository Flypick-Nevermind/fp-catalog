import { describe, expect, it } from "vitest";
import {
  computeJastipFinalPrice,
  extractSpecWeightGrams,
  getPublicAttributes,
  isInternalAttribute,
  isSub200gCategory,
} from "@/lib/jastip-calc";

describe("jastip-calc", () => {
  it("filters out internal __ attributes from public attributes", () => {
    const attrs = [
      { key: "Weight", value: "500 gr" },
      { key: "__jastip_calc", value: "{}" },
      { key: "__internal_flag", value: "1" },
    ];
    expect(isInternalAttribute(attrs[1])).toBe(true);
    expect(getPublicAttributes(attrs)).toEqual([
      { key: "Weight", value: "500 gr" },
    ]);
  });

  it("extractSpecWeightGrams parses grams and kg", () => {
    expect(
      extractSpecWeightGrams([{ key: "Weight", value: "350 gr" }])
    ).toBe(350);
    expect(
      extractSpecWeightGrams([{ key: "Berat", value: "1.5 kg" }])
    ).toBe(1500);
    expect(extractSpecWeightGrams([])).toBe(0);
  });

  it("applies minimum 200g rule for general categories but not food/snack", () => {
    expect(isSub200gCategory("Snack & Makanan")).toBe(true);
    expect(isSub200gCategory("Tas Wanita")).toBe(false);

    const general = computeJastipFinalPrice(
      {
        weightGrams: 100,
        yuanPrice: 100,
        yuanMultiplier: 2800,
        ratePerKg: 220000,
      },
      { categoryNameOrSlug: "Tas Wanita" }
    );
    expect(general.isMinWeightApplied).toBe(true);
    expect(general.chargeableKg).toBe(0.2);
    expect(general.baseItemPrice).toBe(280000);
    expect(general.shippingCost).toBe(44000);
    expect(general.finalPrice).toBe(324000);

    const food = computeJastipFinalPrice(
      {
        weightGrams: 100,
        yuanPrice: 100,
        yuanMultiplier: 2800,
        ratePerKg: 220000,
      },
      { categoryNameOrSlug: "Snack & Makanan" }
    );
    expect(food.isMinWeightApplied).toBe(false);
    expect(food.chargeableKg).toBe(0.1);
    expect(food.shippingCost).toBe(22000);
    expect(food.finalPrice).toBe(302000);
  });
});
