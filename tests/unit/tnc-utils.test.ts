import { describe, expect, it } from "vitest";
import {
  normalizeAdminTncTypeDetail,
  normalizeAdminTncTypes,
  normalizePublicTncTypes,
  normalizeTncCode,
  validateTncItemCreateInput,
  validateTncItemUpdateInput,
  validateTncTypeInput,
} from "@/lib/tnc-utils";

describe("tnc-utils: code normalization & validation", () => {
  it("normalizes TnC type codes into safe lowercase slugs", () => {
    expect(normalizeTncCode("  Refund Policy!! ")).toBe("refund-policy");
    expect(normalizeTncCode("Shipping_2026")).toBe("shipping_2026");
  });

  it("validates TnC type inputs", () => {
    expect(
      validateTncTypeInput({ code: "", name: "Kebijakan" })
    ).toBe("Kode tipe TnC wajib diisi.");
    expect(
      validateTncTypeInput({ code: "refund", name: "  " })
    ).toBe("Nama tipe TnC wajib diisi.");
    expect(
      validateTncTypeInput({ code: "refund", name: "Refund", sort_order: -1 })
    ).toBe("Urutan (sort order) tidak boleh negatif.");
    expect(
      validateTncTypeInput({ code: "refund", name: "Refund", sort_order: 0 })
    ).toBeNull();
  });

  it("validates TnC item create & partial update inputs", () => {
    expect(validateTncItemCreateInput({ title: "  " })).toBe(
      "Judul item TnC wajib diisi."
    );
    expect(
      validateTncItemCreateInput({ title: "Maks 7 hari", sort_order: 1 })
    ).toBeNull();

    expect(validateTncItemUpdateInput({ enabled: false })).toBeNull();
    expect(validateTncItemUpdateInput({ title: "" })).toBe(
      "Judul item TnC tidak boleh kosong."
    );
    expect(validateTncItemUpdateInput({ sort_order: -3 })).toBe(
      "Urutan (sort order) tidak boleh negatif."
    );
  });
});

describe("tnc-utils: normalization & sorting", () => {
  it("normalizes and sorts admin TnC types and nested items by sort_order", () => {
    const types = normalizeAdminTncTypes([
      {
        id: "t-2",
        code: "shipping-policy",
        name: "Kebijakan Pengiriman",
        sort_order: 2,
        items: [
          { id: "i-2", title: "B", body: "Body B", sort_order: 5, enabled: true },
          { id: "i-1", title: "A", body: "Body A", sort_order: 1, enabled: false },
        ],
      },
      {
        id: "t-1",
        code: "refund-policy",
        name: "Kebijakan Refund",
        sort_order: 1,
        items: [],
      },
    ]);

    expect(types.map((t) => t.code)).toEqual([
      "refund-policy",
      "shipping-policy",
    ]);
    expect(types[1].items.map((i) => i.id)).toEqual(["i-1", "i-2"]);
    expect(types[1].items[0].enabled).toBe(false);
  });

  it("filters disabled items and empty sections in public TnC normalization", () => {
    const publicTypes = normalizePublicTncTypes([
      {
        code: "empty-policy",
        name: "Kosong",
        sort_order: 0,
        items: [{ title: "Hidden", body: "...", sort_order: 0, enabled: false }],
      },
      {
        code: "refund-policy",
        name: "Kebijakan Refund",
        sort_order: 1,
        items: [
          { title: "Kedua", body: "B", sort_order: 2, enabled: true },
          { title: "Pertama", body: "A", sort_order: 1, enabled: true },
          { title: "Nonaktif", body: "C", sort_order: 0, enabled: false },
        ],
      },
    ]);

    expect(publicTypes).toHaveLength(1);
    expect(publicTypes[0].code).toBe("refund-policy");
    expect(publicTypes[0].items.map((i) => i.title)).toEqual([
      "Pertama",
      "Kedua",
    ]);
  });

  it("normalizes single admin TnC type detail (flat or nested type object)", () => {
    const flatDetail = normalizeAdminTncTypeDetail({
      id: "t-1",
      code: "refund-policy",
      name: "Kebijakan Refund",
      sort_order: 0,
      items: [
        { id: "i-2", title: "Kedua", body: "B", sort_order: 2, enabled: false },
        { id: "i-1", title: "Pertama", body: "A", sort_order: 1, enabled: true },
      ],
    });
    expect(flatDetail?.id).toBe("t-1");
    expect(flatDetail?.items.map((i) => i.id)).toEqual(["i-1", "i-2"]);
    expect(flatDetail?.items[1].enabled).toBe(false);

    const nestedDetail = normalizeAdminTncTypeDetail({
      type: { id: "t-2", code: "shipping-policy", name: "Pengiriman" },
      items: [{ id: "i-3", title: "Kirim", body: "C", sort_order: 0 }],
    });
    expect(nestedDetail?.id).toBe("t-2");
    expect(nestedDetail?.items).toHaveLength(1);

    const noIdDetail = normalizeAdminTncTypeDetail(
      { code: "refund-policy", name: "Refund", items: [] },
      "fallback-id"
    );
    expect(noIdDetail?.id).toBe("fallback-id");
    expect(normalizeAdminTncTypeDetail(null)).toBeNull();
  });
});
