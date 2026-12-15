import { describe, expect, it } from "vitest";
import {
  generateDerivedVariantSku,
  getCartLineKey,
  getCatalogVariantSwatches,
  getVariantPriceSummary,
  mapBackendVariant,
  mapBackendVariants,
  mergeVariantGalleryImages,
  resolveProductFieldsFromVariants,
  validateAndBuildVariantPayload,
} from "@/lib/variant-utils";

describe("variant-utils", () => {
  it("memetakan VariantOut dan mengurutkan gambar is_primary ke depan", () => {
    const variant = mapBackendVariant(
      {
        id: "v-1",
        name: "Hitam / XL",
        sku: "VAR01",
        price: 150000,
        yuan_price: 50,
        attrs: [
          { key: "Warna", value: "Hitam" },
          { key: "Ukuran", value: "XL" },
        ],
        images: [
          { url: "https://cdn.example.com/2.jpg", is_primary: false, order_index: 1 },
          { url: "https://cdn.example.com/1.jpg", is_primary: true, order_index: 0 },
        ],
      },
      "prod-1"
    );

    expect(variant.id).toBe("v-1");
    expect(variant.sku).toBe("VAR01");
    expect(variant.price).toBe(150000);
    expect(variant.yuan_price).toBe(50);
    expect(variant.images[0].image_url).toBe("https://cdn.example.com/1.jpg");
    expect(mapBackendVariants(null, "prod-1")).toEqual([]);
  });

  it("menegakkan aturan price XOR yuan_price pada payload VariantIn", () => {
    const bothRes = validateAndBuildVariantPayload({
      name: "Merah",
      price: 100000,
      yuan_price: 25,
    });
    expect(bothRes.error).toContain("salah satu");

    const neitherRes = validateAndBuildVariantPayload({
      name: "Merah",
      price: 0,
      yuan_price: 0,
    });
    expect(neitherRes.error).toContain("wajib diisi");

    const yuanOnly = validateAndBuildVariantPayload({
      name: "  Biru  ",
      sku: "VAR02",
      yuan_price: 38.5,
      attrs: [{ key: "Warna", value: "Biru" }],
      images: [{ image_url: "https://cdn.example.com/a.jpg", is_primary: false, order_index: 0 }],
    });
    expect(yuanOnly.error).toBeNull();
    expect(yuanOnly.payload).toEqual({
      name: "Biru",
      sku: "VAR02",
      yuan_price: 38.5,
      attrs: [{ key: "Warna", value: "Biru" }],
      images: [{ url: "https://cdn.example.com/a.jpg", is_primary: true, order_index: 0 }],
    });
    expect(yuanOnly.payload).not.toHaveProperty("price");

    const idrOnly = validateAndBuildVariantPayload(
      {
        name: "Putih",
        sku: "",
        price: 245000,
      },
      { isUpdate: true }
    );
    expect(idrOnly.error).toBeNull();
    expect(idrOnly.payload?.price).toBe(245000);
    expect(idrOnly.payload?.sku).toBe("");
    expect(idrOnly.payload).not.toHaveProperty("yuan_price");
  });

  it("memvalidasi SKU dan atribut setengah kosong", () => {
    const badSku = validateAndBuildVariantPayload({
      name: "Hitam",
      sku: "VAR-BAD!",
      price: 100000,
    });
    expect(badSku.error).toContain("SKU");

    const halfAttr = validateAndBuildVariantPayload({
      name: "Hitam",
      price: 100000,
      attrs: [{ key: "Warna", value: "  " }],
    });
    expect(halfAttr.error).toContain("nama dan nilai");
  });

  it("menghitung ringkasan rentang harga varian dan kunci keranjang", () => {
    const variants = mapBackendVariants(
      [
        { id: "v-1", name: "S", price: 100000 },
        { id: "v-2", name: "L", price: 150000 },
      ],
      "p-1"
    );
    expect(getVariantPriceSummary(variants, 90000)).toEqual({
      count: 2,
      minPrice: 100000,
      maxPrice: 150000,
      hasRange: true,
    });
    expect(getVariantPriceSummary([], 90000)).toEqual({
      count: 0,
      minPrice: 90000,
      maxPrice: 90000,
      hasRange: false,
    });

    expect(getCartLineKey("p-1")).toBe("p-1");
    expect(getCartLineKey("p-1", "v-2")).toBe("p-1::v-2");
  });

  it("menurunkan SKU varian otomatis dengan format {SKU_INDUK}V{URUTAN}", () => {
    expect(generateDerivedVariantSku("FP001", [])).toBe("FP001V1");
    expect(
      generateDerivedVariantSku("FP001", [
        { id: "v1", sku: "FP001V1" },
        { id: "v2", sku: "FP001V2" },
      ])
    ).toBe("FP001V3");

    // Saat mengedit varian yang sudah ada, SKU miliknya sendiri tidak ikut menaikkan nomor urut
    expect(
      generateDerivedVariantSku(
        "FP001",
        [{ id: "v1", sku: "FP001V1" }],
        "v1"
      )
    ).toBe("FP001V1");

    // Jika produk induk tidak punya SKU, fallback ke prefix FP
    expect(generateDerivedVariantSku("", [])).toBe("FPV1");
  });

  it("menggabungkan foto produk induk dan varian dengan posisi tetap tanpa duplikat", () => {
    const productImages = [
      {
        id: "p-1",
        product_id: "prod-1",
        image_url: "https://cdn.example.com/cover.jpg",
        is_primary: true,
        order_index: 0,
      },
      {
        id: "p-2",
        product_id: "prod-1",
        image_url: "https://cdn.example.com/size-chart.jpg",
        is_primary: false,
        order_index: 1,
      },
    ];
    const variants = mapBackendVariants(
      [
        {
          id: "v-1",
          name: "Kuning",
          price: 100000,
          images: [
            {
              url: "https://cdn.example.com/kuning.jpg",
              is_primary: true,
              order_index: 0,
            },
          ],
        },
        {
          id: "v-2",
          name: "Biru",
          price: 120000,
          images: [
            {
              url: "https://cdn.example.com/biru.jpg",
              is_primary: true,
              order_index: 0,
            },
          ],
        },
      ],
      "prod-1"
    );

    const merged = mergeVariantGalleryImages(productImages, variants);
    expect(merged.map((i) => i.image_url)).toEqual([
      "https://cdn.example.com/cover.jpg",
      "https://cdn.example.com/size-chart.jpg",
      "https://cdn.example.com/kuning.jpg",
      "https://cdn.example.com/biru.jpg",
    ]);
    expect(merged[0].is_primary).toBe(true);

    const swatches = getCatalogVariantSwatches(variants);
    expect(swatches.map((s) => s.id)).toEqual(["v-1", "v-2"]);
  });

  it("menyertakan id varian saat mode update dan resolves fields dari cheapest_variant P7", () => {
    const updatePayload = validateAndBuildVariantPayload(
      {
        id: "var-existing-1",
        name: "Hitam L",
        sku: "SOZE01",
        price: 280000,
      },
      { isUpdate: true }
    );
    expect(updatePayload.error).toBeNull();
    expect(updatePayload.payload?.id).toBe("var-existing-1");

    const resolvedP7 = resolveProductFieldsFromVariants({
      productId: "prod-p7",
      rawCheapestVariant: {
        id: "v-cheap",
        name: "S",
        sku: "SOZE04",
        price: 154000,
        yuan_price: 55,
        attrs: [{ key: "ukuran", value: "S" }],
        images: [
          { url: "https://cdn.example.com/s.jpg", is_primary: true, order_index: 0 },
        ],
      },
      rawVariants: [],
      preferDisplayPrice: true,
    });
    expect(resolvedP7.price).toBe(154000);
    expect(resolvedP7.yuan_price).toBe(55);
    expect(resolvedP7.sku).toBe("SOZE04");
    expect(resolvedP7.product_images[0].image_url).toBe(
      "https://cdn.example.com/s.jpg"
    );
    expect(resolvedP7.attributes).toEqual([{ key: "ukuran", value: "S" }]);
  });
});
