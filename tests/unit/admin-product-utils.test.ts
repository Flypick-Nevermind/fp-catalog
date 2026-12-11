import { describe, expect, it } from "vitest";
import { filterAdminProducts } from "@/lib/admin-product-utils";
import type { Category, Product } from "@/types/database";

const CATEGORIES: Category[] = [
  { id: "cat-1", name: "Snack", slug: "snack", parent_id: null, created_at: "" },
  {
    id: "cat-2",
    name: "Cokelat",
    slug: "cokelat",
    parent_id: "cat-1",
    created_at: "",
  },
  { id: "cat-3", name: "Tas", slug: "tas", parent_id: null, created_at: "" },
];

const PRODUCTS: Product[] = [
  {
    id: "p-1",
    name: "KitKat Matcha",
    sku: "FP001",
    slug: "kitkat-matcha",
    description: "",
    price: 55000,
    category_id: "cat-2",
    class_id: "cls-snack",
    attributes: [],
    status: "published",
    created_at: "",
  },
  {
    id: "p-2",
    name: "Totebag Kanvas",
    sku: "FP002",
    slug: "totebag-kanvas",
    description: "",
    price: 120000,
    category_id: "cat-3",
    class_id: "cls-branded",
    attributes: [],
    status: "draft",
    created_at: "",
  },
  {
    id: "p-3",
    name: "Produk Belum Berkategori",
    sku: "FP003",
    slug: "produk-belum-berkategori",
    description: "",
    price: 75000,
    category_id: null,
    class_id: null,
    attributes: [],
    status: "published",
    created_at: "",
  },
];

describe("admin-product-utils", () => {
  it("filters uncategorized products accurately", () => {
    const result = filterAdminProducts(PRODUCTS, CATEGORIES, {
      statusFilter: "all",
      categoryFilter: "uncategorized",
      searchQuery: "",
    });
    expect(result.map((p) => p.id)).toEqual(["p-3"]);
  });

  it("filters inclusively when selecting a parent category", () => {
    const result = filterAdminProducts(PRODUCTS, CATEGORIES, {
      statusFilter: "all",
      categoryFilter: "cat-1",
      searchQuery: "",
    });
    expect(result.map((p) => p.id)).toEqual(["p-1"]);
  });

  it("filters by status and searches across name, slug, SKU, and category path", () => {
    expect(
      filterAdminProducts(PRODUCTS, CATEGORIES, {
        statusFilter: "draft",
        categoryFilter: "all",
        searchQuery: "fp002",
      }).map((p) => p.id)
    ).toEqual(["p-2"]);

    expect(
      filterAdminProducts(PRODUCTS, CATEGORIES, {
        statusFilter: "published",
        categoryFilter: "all",
        searchQuery: "snack > cokelat",
      }).map((p) => p.id)
    ).toEqual(["p-1"]);
  });

  it("filters by product class_id and unclassified products", () => {
    expect(
      filterAdminProducts(PRODUCTS, CATEGORIES, {
        statusFilter: "all",
        categoryFilter: "all",
        classFilter: "cls-branded",
        searchQuery: "",
      }).map((p) => p.id)
    ).toEqual(["p-2"]);

    expect(
      filterAdminProducts(PRODUCTS, CATEGORIES, {
        statusFilter: "all",
        categoryFilter: "all",
        classFilter: "unclassified",
        searchQuery: "",
      }).map((p) => p.id)
    ).toEqual(["p-3"]);
  });
});
