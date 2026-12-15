import { describe, expect, it } from "vitest";
import {
  buildCategoryTree,
  getCategoryPathLabel,
  getInclusiveCategoryIds,
  getParentCategories,
  isCategoryOrParentSub200g,
  resolveCategoryProductCounts,
} from "@/lib/category-utils";
import type { Category } from "@/types/database";

const CATEGORIES: Category[] = [
  { id: "c1", name: "Snack", slug: "snack", parent_id: null, created_at: "" },
  {
    id: "c2",
    name: "Cokelat",
    slug: "cokelat",
    parent_id: "c1",
    created_at: "",
  },
  { id: "c3", name: "Tas", slug: "tas", parent_id: null, created_at: "" },
];

describe("category-utils", () => {
  it("buildCategoryTree groups children under sorted parents", () => {
    const tree = buildCategoryTree(CATEGORIES);
    expect(tree.map((n) => n.parent.name)).toEqual(["Snack", "Tas"]);
    expect(tree[0].children.map((c) => c.name)).toEqual(["Cokelat"]);
    expect(tree[1].children).toEqual([]);
  });

  it("getCategoryPathLabel formats parent > child and falls back cleanly", () => {
    expect(getCategoryPathLabel(CATEGORIES, "c2")).toBe("Snack > Cokelat");
    expect(getCategoryPathLabel(CATEGORIES, "c3")).toBe("Tas");
    expect(getCategoryPathLabel(CATEGORIES, "unknown", "Fallback")).toBe(
      "Fallback"
    );
  });

  it("getInclusiveCategoryIds includes child categories for parent", () => {
    const ids = getInclusiveCategoryIds(CATEGORIES, "snack");
    expect(Array.from(ids).sort()).toEqual(["c1", "c2"]);
    expect(Array.from(getInclusiveCategoryIds(CATEGORIES, "c2"))).toEqual([
      "c2",
    ]);
  });

  it("isCategoryOrParentSub200g inherits food/snack rule from parent", () => {
    expect(isCategoryOrParentSub200g(CATEGORIES, "c2")).toBe(true);
    expect(isCategoryOrParentSub200g(CATEGORIES, "c3")).toBe(false);
  });

  it("promotes orphaned child categories to top-level parents when parent is deleted", () => {
    const withOrphan: Category[] = [
      { id: "c2", name: "Cokelat", slug: "cokelat", parent_id: "deleted-parent", created_at: "" },
      { id: "c3", name: "Tas", slug: "tas", parent_id: null, created_at: "" },
    ];

    expect(getParentCategories(withOrphan).map((c) => c.id)).toEqual(["c2", "c3"]);
    const tree = buildCategoryTree(withOrphan);
    expect(tree.map((n) => n.parent.id)).toEqual(["c2", "c3"]);
    expect(tree[0].children).toEqual([]);
  });

  it("resolveCategoryProductCounts does not double-count inclusive parent server counts", () => {
    const withCounts: Category[] = [
      { id: "p1", name: "SQUISHY", slug: "squishy", parent_id: null, product_count: 75, created_at: "" },
      { id: "c1", name: "Slow Rising", slug: "slow-rising", parent_id: "p1", product_count: 63, created_at: "" },
      { id: "c2", name: "Taba", slug: "taba", parent_id: "p1", product_count: 9, created_at: "" },
      { id: "c3", name: "Mini Taba", slug: "mini-taba", parent_id: "p1", product_count: 3, created_at: "" },
      { id: "p2", name: "BAG", slug: "bag", parent_id: null, product_count: 70, created_at: "" },
      { id: "c4", name: "Sling Bag", slug: "sling-bag", parent_id: "p2", product_count: 22, created_at: "" },
    ];

    const counts = resolveCategoryProductCounts(withCounts);
    expect(counts["p1"]).toBe(75);
    expect(counts["squishy"]).toBe(75);
    expect(counts["c1"]).toBe(63);
    expect(counts["p2"]).toBe(70);
    expect(counts["c4"]).toBe(22);
  });

  it("resolveCategoryProductCounts accumulates child products when server counts are absent", () => {
    const counts = resolveCategoryProductCounts(CATEGORIES, [
      { category_id: "c2", categories: { slug: "cokelat" } },
      { category_id: "c3", categories: { slug: "tas" } },
    ]);

    expect(counts["c1"]).toBe(1);
    expect(counts["snack"]).toBe(1);
    expect(counts["c2"]).toBe(1);
    expect(counts["c3"]).toBe(1);
  });
});
