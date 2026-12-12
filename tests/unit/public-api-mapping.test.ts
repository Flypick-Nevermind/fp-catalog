import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchPublicProductsForCategoryFilter,
  mapPublicProduct,
} from "@/lib/public-api";
import type { Category } from "@/types/database";

describe("public-api: mapPublicProduct pricing & class fields", () => {
  it("uses display_price as public price when display_price is provided", () => {
    const product = mapPublicProduct({
      id: "prod-1",
      name: "Pocky Matcha",
      slug: "pocky-matcha",
      price: 8000,
      display_price: 12000,
      class_id: "cls-snack",
      class_name: "Food & Snack",
    });

    expect(product.price).toBe(12000);
    expect(product.display_price).toBe(12000);
    expect(product.class_id).toBe("cls-snack");
    expect(product.class_name).toBe("Food & Snack");
  });

  it("falls back to base price when display_price is null or omitted", () => {
    const product = mapPublicProduct({
      id: "prod-2",
      name: "Tas Kanvas",
      slug: "tas-kanvas",
      price: 95000,
      display_price: null,
      class_id: null,
      class_name: null,
    });

    expect(product.price).toBe(95000);
    expect(product.display_price).toBeNull();
    expect(product.class_id).toBeNull();
    expect(product.class_name).toBeNull();
  });
});

describe("public-api: fetchPublicProductsForCategoryFilter", () => {
  const categories: Category[] = [
    {
      id: "cat-squishy",
      name: "Squishy",
      slug: "squishy",
      parent_id: null,
      created_at: "",
    },
    {
      id: "cat-crunchy",
      name: "Crunchy",
      slug: "squishy-crunchy",
      parent_id: "cat-squishy",
      created_at: "",
    },
    {
      id: "cat-bag",
      name: "Bag",
      slug: "bag",
      parent_id: null,
      created_at: "",
    },
  ];

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("merges parent and subcategory products without duplicates when selecting a parent category", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      const catId = url.searchParams.get("category_id");

      if (catId === "cat-squishy") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                {
                  id: "p-squishy",
                  name: "Squishy Bread",
                  slug: "squishy-bread",
                  price: 45000,
                  category_id: "cat-squishy",
                },
              ],
              total: 1,
              page: 1,
              per_page: 100,
            },
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: "p-crunchy",
                name: "Crunchy Banana",
                slug: "crunchy-banana",
                price: 55000,
                category_id: "cat-crunchy",
              },
            ],
            total: 1,
            page: 1,
            per_page: 100,
          },
        }),
        { status: 200 }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchPublicProductsForCategoryFilter({
      categoryId: "cat-squishy",
      categories,
      perPage: 20,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.isComplete).toBe(true);
    expect(res.total).toBe(2);
    expect(res.items.map((p) => p.id)).toEqual(["p-squishy", "p-crunchy"]);
  });

  it("uses standard paged fetch for leaf categories without subcategories", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: "p-bag",
                name: "Canvas Tote",
                slug: "canvas-tote",
                price: 90000,
                category_id: "cat-bag",
              },
            ],
            total: 53,
            page: 1,
            per_page: 20,
          },
        }),
        { status: 200 }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    const res = await fetchPublicProductsForCategoryFilter({
      categoryId: "cat-bag",
      categories,
      perPage: 20,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.isComplete).toBe(false);
    expect(res.total).toBe(53);
    expect(res.items.map((p) => p.id)).toEqual(["p-bag"]);
  });
});
