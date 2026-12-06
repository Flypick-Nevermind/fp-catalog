import { describe, expect, it } from "vitest";
import {
  cn,
  formatDateWIB,
  formatIDR,
  generateProductSku,
  isValidProductSku,
  sanitizeProductSkuInput,
  slugify,
} from "@/lib/utils";

describe("utils", () => {
  it("formatIDR formats integer IDR without decimals", () => {
    const formatted = formatIDR(250000);
    expect(formatted).toContain("Rp");
    expect(formatted).toContain("250.000");
  });

  it("formatDateWIB formats ISO timestamp deterministically in WIB (UTC+7)", () => {
    // 2026-12-05T15:30:00.000Z => 22:30 WIB on 05 Des 2026
    expect(formatDateWIB("2026-12-05T15:30:00.000Z")).toBe("05 Des 2026, 22:30");
    expect(formatDateWIB(undefined)).toBe("-");
    expect(formatDateWIB("invalid-date")).toBe("-");
  });

  it("slugify normalizes text into URL-safe slugs", () => {
    expect(slugify("  Tas Kulit Premium (2026)! ")).toBe("tas-kulit-premium-2026");
  });

  it("cn merges tailwind classes cleanly", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("isValidProductSku and sanitizeProductSkuInput enforce alphanumeric <= 32 chars", () => {
    expect(isValidProductSku("")).toBe(true);
    expect(isValidProductSku("FLYK100")).toBe(true);
    expect(isValidProductSku("FLYK-100")).toBe(false);
    expect(isValidProductSku("A".repeat(33))).toBe(false);
    expect(sanitizeProductSkuInput("FLYK-100 abc!")).toBe("FLYK100abc");
    expect(sanitizeProductSkuInput("A".repeat(40))).toHaveLength(32);

    const generated = generateProductSku();
    expect(generated).toMatch(/^FP\d{4}$/);
    expect(isValidProductSku(generated)).toBe(true);
  });
});
