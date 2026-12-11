import { describe, expect, it } from "vitest";
import { mapPublicProduct } from "@/lib/public-api";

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
