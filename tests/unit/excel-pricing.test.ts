import { describe, expect, it } from "vitest";
import {
  buildProductCatalogWorksheets,
  parseProductImportFile,
} from "@/lib/excel";
import type { Category, PriceRule, Product, ProductClass } from "@/types/database";

const CATEGORIES: Category[] = [
  { id: "cat-1", name: "Jacket", slug: "jacket", parent_id: null, created_at: "" },
];

const CLASSES: ProductClass[] = [
  { id: "cls-branded", code: "branded", name: "Branded" },
];

const RULES: PriceRule[] = [
  {
    id: "rule-1",
    class_id: "cls-branded",
    name: "Branded +25rb",
    price_min: 0,
    price_max: 100000,
    formula_type: "add_flat",
    value: 25000,
    enabled: true,
  },
];

const PRODUCTS: Product[] = [
  {
    id: "prod-1",
    name: "Branded Cap",
    sku: "FP001",
    slug: "branded-cap",
    description: "Topi branded",
    price: 60000,
    category_id: "cat-1",
    class_id: "cls-branded",
    attributes: [],
    status: "published",
    created_at: "",
  },
  {
    id: "prod-2",
    name: "Plain Tote",
    sku: "FP002",
    slug: "plain-tote",
    description: "",
    price: 45000,
    category_id: "cat-1",
    class_id: null,
    attributes: [],
    status: "draft",
    created_at: "",
  },
];

describe("excel pricing columns (Class & Harga Markup)", () => {
  it("exports Klasifikasi (Class) and calculated Harga Markup (Rp) columns", () => {
    const sheets = buildProductCatalogWorksheets(PRODUCTS, CATEGORIES, {
      productClasses: CLASSES,
      priceRules: RULES,
    });
    const dataSheet = sheets[0];
    const headers = dataSheet.columns.map((c) => c.header);

    const classCol = headers.indexOf("Klasifikasi (Class)");
    const finalPriceCol = headers.indexOf("Harga Jual Final (Rp)");
    const markupCol = headers.indexOf("Harga Markup (Rp)");

    expect(classCol).toBeGreaterThan(-1);
    expect(finalPriceCol).toBeGreaterThan(-1);
    expect(markupCol).toBeGreaterThan(-1);

    expect(dataSheet.rows[0][classCol].value).toBe("Branded");
    expect(dataSheet.rows[0][finalPriceCol].value).toBe(60000);
    expect(dataSheet.rows[0][markupCol].value).toBe(85000);

    expect(dataSheet.rows[1][classCol].value).toBe("");
    expect(dataSheet.rows[1][finalPriceCol].value).toBe(45000);
    expect(dataSheet.rows[1][markupCol].value).toBe("");
  });

  it("parses Klasifikasi (Class) on CSV import and ignores Harga Markup (Rp)", async () => {
    const csv = [
      "Nama Produk *,Kategori,Klasifikasi (Class),Status (published/draft),Harga Jual Final (Rp),Harga Markup (Rp)",
      "Branded Cap,Jacket,Branded,published,60000,85000",
    ].join("\n");
    const file = new File([csv], "import-test.csv", { type: "text/csv" });

    const parsed = await parseProductImportFile(file);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].className).toBe("Branded");
    expect(parsed.rows[0].finalPrice).toBe(60000);
  });

  it("does not confuse 'Product Class' column with 'Product Name' even when listed first", async () => {
    const csv = [
      "Product Class,Product Name,Price",
      "Branded,Leather Wallet,125000",
    ].join("\n");
    const file = new File([csv], "order-test.csv", { type: "text/csv" });

    const parsed = await parseProductImportFile(file);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].name).toBe("Leather Wallet");
    expect(parsed.rows[0].className).toBe("Branded");
    expect(parsed.rows[0].finalPrice).toBe(125000);
  });
});
