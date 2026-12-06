import { describe, expect, it } from "vitest";
import {
  buildCategoryTree,
  getCategoryPathLabel,
  getInclusiveCategoryIds,
  getParentCategories,
  isCategoryOrParentSub200g,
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
});
