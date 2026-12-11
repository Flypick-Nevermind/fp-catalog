import { describe, expect, it } from "vitest";
import {
  buildActiveRulesByClassMap,
  extractPriceRuleList,
  findBandOverlap,
  normalizePriceRule,
  resolveProductMarkupPrice,
  simulateDisplayPrice,
  validatePartialPriceRuleInput,
  validatePriceRuleInput,
} from "@/lib/price-rules-utils";
import type { PriceRule, ProductClass } from "@/types/database";

const SAMPLE_RULES: PriceRule[] = [
  {
    id: "r-floor",
    class_id: "cls-1",
    name: "Floor snack murah",
    price_min: 0,
    price_max: 9999,
    formula_type: "floor",
    value: 10000,
    enabled: true,
  },
  {
    id: "r-flat",
    class_id: "cls-1",
    name: "Flat 10rb-50rb",
    price_min: 10000,
    price_max: 50000,
    formula_type: "add_flat",
    value: 5000,
    enabled: true,
  },
  {
    id: "r-pct",
    class_id: "cls-1",
    name: "Persen > 100rb",
    price_min: 100000,
    price_max: null,
    formula_type: "add_percent",
    value: 15,
    enabled: true,
  },
  {
    id: "r-disabled",
    class_id: "cls-1",
    name: "Disabled gap rule",
    price_min: 60000,
    price_max: 90000,
    formula_type: "add_flat",
    value: 20000,
    enabled: false,
  },
];

describe("price-rules-utils: simulateDisplayPrice", () => {
  it("applies floor formula when base is below floor value", () => {
    const res = simulateDisplayPrice(6500, SAMPLE_RULES);
    expect(res.out).toBe(10000);
    expect(res.via?.id).toBe("r-floor");
  });

  it("keeps base price when floor value is already smaller or equal", () => {
    const floorHighRule: PriceRule = {
      id: "r-floor-2",
      class_id: "cls-1",
      name: "Floor 8000",
      price_min: 5000,
      price_max: 15000,
      formula_type: "floor",
      value: 8000,
      enabled: true,
    };
    const res = simulateDisplayPrice(12000, [floorHighRule]);
    expect(res.out).toBe(12000);
    expect(res.via?.id).toBe("r-floor-2");
  });

  it("applies add_flat and add_percent formulas without chaining", () => {
    const flatRes = simulateDisplayPrice(30000, SAMPLE_RULES);
    expect(flatRes.out).toBe(35000);
    expect(flatRes.via?.id).toBe("r-flat");

    const pctRes = simulateDisplayPrice(120000, SAMPLE_RULES);
    expect(pctRes.out).toBe(138000);
    expect(pctRes.via?.id).toBe("r-pct");
  });

  it("returns base price unchanged in gap bands or when matching rule is disabled", () => {
    const gapRes = simulateDisplayPrice(75000, SAMPLE_RULES);
    expect(gapRes.out).toBe(75000);
    expect(gapRes.via).toBeNull();
  });

  it("matches rule with null price_min as starting from 0", () => {
    const openStartRule: PriceRule = {
      id: "r-open",
      class_id: "cls-1",
      name: "Open start",
      price_min: null,
      price_max: 5000,
      formula_type: "add_flat",
      value: 2000,
      enabled: true,
    };
    expect(simulateDisplayPrice(0, [openStartRule]).out).toBe(2000);
    expect(simulateDisplayPrice(5000, [openStartRule]).out).toBe(7000);
  });
});

describe("price-rules-utils: findBandOverlap", () => {
  it("returns null for non-overlapping enabled rules even when disabled rule overlaps", () => {
    const overlapCheck = findBandOverlap(SAMPLE_RULES, {
      price_min: 50001,
      price_max: 99999,
      enabled: true,
    });
    expect(overlapCheck).toBeNull();
  });

  it("detects inclusive boundary overlap on exact boundary value", () => {
    const overlap = findBandOverlap(SAMPLE_RULES, {
      price_min: 50000,
      price_max: 70000,
      enabled: true,
    });
    expect(overlap).not.toBeNull();
    expect(overlap?.[0].id).toBe("r-flat");
    expect(overlap?.[2]).toBe(50000);
  });

  it("ignores self when editing an existing rule and ignores disabled candidates", () => {
    const editingSelf = findBandOverlap(SAMPLE_RULES, {
      id: "r-flat",
      price_min: 10000,
      price_max: 55000,
      enabled: true,
    });
    expect(editingSelf).toBeNull();

    const disabledDraft = findBandOverlap(SAMPLE_RULES, {
      price_min: 0,
      price_max: 200000,
      enabled: false,
    });
    expect(disabledDraft).toBeNull();
  });

  it("detects overlap against open-ended rule (price_max = null)", () => {
    const overlap = findBandOverlap(SAMPLE_RULES, {
      price_min: 150000,
      price_max: null,
      enabled: true,
    });
    expect(overlap).not.toBeNull();
    expect(overlap?.[0].id).toBe("r-pct");
    expect(overlap?.[2]).toBe(150000);
  });
});

describe("price-rules-utils: validation", () => {
  it("validates complete create inputs", () => {
    expect(
      validatePriceRuleInput({
        class_id: "",
        name: "Test",
        price_min: 0,
        price_max: 10000,
        formula_type: "floor",
        value: 5000,
        enabled: true,
      })
    ).toBe("Klasifikasi wajib dipilih.");

    expect(
      validatePriceRuleInput({
        class_id: "cls-1",
        name: "Test",
        price_min: 20000,
        price_max: 10000,
        formula_type: "floor",
        value: 5000,
        enabled: true,
      })
    ).toContain("Band harga tidak valid");

    expect(
      validatePriceRuleInput({
        class_id: "cls-1",
        name: "Test",
        price_min: 0,
        price_max: null,
        formula_type: "add_percent",
        value: 0,
        enabled: true,
      })
    ).toBe("Nilai formula harus lebih dari 0.");

    expect(
      validatePriceRuleInput({
        class_id: "cls-1",
        name: "Valid Rule",
        price_min: 0,
        price_max: 10000,
        formula_type: "add_flat",
        value: 2500,
        enabled: true,
      })
    ).toBeNull();
  });

  it("validates partial update inputs", () => {
    expect(validatePartialPriceRuleInput({ enabled: false })).toBeNull();
    expect(validatePartialPriceRuleInput({ value: -10 })).toBe(
      "Nilai formula harus lebih dari 0."
    );
    expect(
      validatePartialPriceRuleInput({ price_min: 50000, price_max: 10000 })
    ).toContain("Band harga tidak valid");
  });
});

describe("price-rules-utils: normalization & list extraction", () => {
  it("extracts rules from direct array or wrapped { items } / { rules } payload", () => {
    const rawRule = {
      id: "r-1",
      class_id: "cls-1",
      name: "Branded > 500rb",
      price_min: "500000",
      price_max: null,
      formula_type: "add_percent",
      value: "10",
      enabled: true,
    };

    expect(extractPriceRuleList([rawRule])).toHaveLength(1);
    expect(extractPriceRuleList({ items: [rawRule] })[0].price_min).toBe(500000);
    expect(extractPriceRuleList({ rules: [rawRule] })[0].value).toBe(10);
  });

  it("computes numeric math accurately even if rule numbers arrive as strings", () => {
    const stringyRule = normalizePriceRule({
      id: "r-str",
      class_id: "cls-1",
      name: "Flat string",
      price_min: "0" as unknown as number,
      price_max: "100000" as unknown as number,
      formula_type: "add_flat",
      value: "25000" as unknown as number,
      enabled: true,
    });

    expect(simulateDisplayPrice(60000, [stringyRule]).out).toBe(85000);
  });
});

describe("price-rules-utils: resolveProductMarkupPrice", () => {
  const rulesByClass = new Map<string, PriceRule[]>([
    ["cls-1", SAMPLE_RULES],
  ]);
  const classesById = new Map<string, ProductClass>([
    ["cls-1", { id: "cls-1", code: "branded", name: "Branded" }],
  ]);

  it("prefers backend display_price when provided", () => {
    const res = resolveProductMarkupPrice(
      {
        price: 120000,
        display_price: 150000,
        class_id: "cls-1",
        class_name: null,
      },
      rulesByClass,
      classesById
    );
    expect(res.source).toBe("backend");
    expect(res.displayPrice).toBe(150000);
    expect(res.delta).toBe(30000);
    expect(res.className).toBe("Branded");
  });

  it("falls back to active rules simulation when backend display_price is missing", () => {
    const res = resolveProductMarkupPrice(
      {
        price: 120000,
        display_price: null,
        class_id: "cls-1",
        class_name: null,
      },
      rulesByClass,
      classesById
    );
    expect(res.source).toBe("simulated");
    expect(res.displayPrice).toBe(138000);
    expect(res.delta).toBe(18000);
    expect(res.matchedRule?.id).toBe("r-pct");
    expect(res.className).toBe("Branded");
  });

  it("returns base price without markup when product has no class_id", () => {
    const res = resolveProductMarkupPrice(
      {
        price: 120000,
        display_price: null,
        class_id: null,
        class_name: null,
      },
      rulesByClass,
      classesById
    );
    expect(res.hasClass).toBe(false);
    expect(res.displayPrice).toBe(120000);
    expect(res.delta).toBe(0);
    expect(res.source).toBe("base");
  });

  it("returns base price with hasClass=true when product falls in a gap band", () => {
    const res = resolveProductMarkupPrice(
      {
        price: 75000,
        display_price: null,
        class_id: "cls-1",
        class_name: "Branded",
      },
      rulesByClass,
      classesById
    );
    expect(res.hasClass).toBe(true);
    expect(res.displayPrice).toBe(75000);
    expect(res.delta).toBe(0);
    expect(res.matchedRule).toBeNull();
    expect(res.source).toBe("base");
  });

  it("buildActiveRulesByClassMap groups only enabled rules by class_id", () => {
    const grouped = buildActiveRulesByClassMap(SAMPLE_RULES);
    expect(grouped.get("cls-1")?.map((r) => r.id)).toEqual([
      "r-floor",
      "r-flat",
      "r-pct",
    ]);
  });
});
