import { formatIDR } from "@/lib/utils";
import {
  PriceRule,
  PriceRuleFormulaType,
  Product,
  ProductClass,
} from "@/types/database";

export interface PriceRuleInput {
  class_id: string;
  name: string;
  price_min: number | null;
  price_max: number | null;
  formula_type: PriceRuleFormulaType;
  value: number;
  enabled: boolean;
}

export interface PriceRuleSimulationResult {
  out: number;
  via: PriceRule | null;
  detail: string;
}

export interface BandOverlapCandidate {
  id?: string;
  price_min: number | null;
  price_max: number | null;
  enabled: boolean;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Menormalisasi 1 objek PriceRule dari backend (mengantisipasi angka berbentuk string).
 */
export function normalizePriceRule(raw: Partial<PriceRule> & Record<string, unknown>): PriceRule {
  return {
    id: String(raw.id ?? ""),
    class_id: String(raw.class_id ?? ""),
    name: String(raw.name ?? ""),
    price_min: toNullableNumber(raw.price_min),
    price_max: toNullableNumber(raw.price_max),
    formula_type: (raw.formula_type as PriceRuleFormulaType) || "floor",
    value: Number(raw.value ?? 0) || 0,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : Boolean(raw.enabled),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

/**
 * Mengekstrak daftar PriceRule dari payload array langsung maupun wrapper `{ items }` / `{ rules }`.
 */
export function extractPriceRuleList(payload: unknown): PriceRule[] {
  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.rules)) list = obj.rules;
  }
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map(normalizePriceRule);
}

/**
 * Menghitung simulasi `display_price` sekali jalan (non-chaining) dari harga base IDR
 * berdasarkan rule aktif yang band-nya mencakup `base`.
 */
export function simulateDisplayPrice(
  base: number,
  rules: PriceRule[]
): PriceRuleSimulationResult {
  const numericBase = Number(base);
  const matched = rules.find((r) => {
    const min = toNullableNumber(r.price_min) ?? 0;
    const max = toNullableNumber(r.price_max);
    return (
      Boolean(r.enabled) &&
      numericBase >= min &&
      (max === null || numericBase <= max)
    );
  });
  if (!matched) {
    return { out: numericBase, via: null, detail: "" };
  }
  const ruleValue = Number(matched.value) || 0;
  if (matched.formula_type === "floor") {
    return {
      out: Math.max(numericBase, ruleValue),
      via: matched,
      detail: `max(${formatIDR(numericBase)}, ${formatIDR(ruleValue)})`,
    };
  }
  if (matched.formula_type === "add_flat") {
    return {
      out: numericBase + ruleValue,
      via: matched,
      detail: `${formatIDR(numericBase)} + ${formatIDR(ruleValue)}`,
    };
  }
  const extra = Math.round((numericBase * ruleValue) / 100);
  return {
    out: numericBase + extra,
    via: matched,
    detail: `${formatIDR(numericBase)} + ${formatIDR(extra)} (${ruleValue}%)`,
  };
}

/**
 * Mendeteksi pasangan rule aktif dengan rentang harga [min, max] yang saling bertumpuk.
 * Mengembalikan pasangan rule serta titik awal overlap, atau `null` jika aman.
 */
export function findBandOverlap(
  rules: PriceRule[],
  candidate?: BandOverlapCandidate
): [PriceRule, PriceRule, number] | null {
  const list = candidate
    ? [
        ...rules.filter((r) => r.id !== candidate.id && r.enabled),
        ...(candidate.enabled
          ? [
              {
                id: candidate.id || "__draft__",
                class_id: "",
                name: "(Form saat ini)",
                price_min: candidate.price_min,
                price_max: candidate.price_max,
                formula_type: "floor" as PriceRuleFormulaType,
                value: 0,
                enabled: true,
              },
            ]
          : []),
      ]
    : rules.filter((r) => r.enabled);

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const lo = Math.max(a.price_min ?? 0, b.price_min ?? 0);
      const hiA = a.price_max ?? Infinity;
      const hiB = b.price_max ?? Infinity;
      const hi = Math.min(hiA, hiB);
      if (lo <= hi) {
        return [a, b, lo];
      }
    }
  }
  return null;
}

/**
 * Memvalidasi payload lengkap pembuatan price rule.
 */
export function validatePriceRuleInput(input: PriceRuleInput): string | null {
  if (!input.class_id?.trim()) return "Klasifikasi wajib dipilih.";
  if (!input.name?.trim()) return "Label rule wajib diisi.";
  if (!Number.isFinite(input.value) || input.value <= 0) {
    return "Nilai formula harus lebih dari 0.";
  }
  return validateBandBounds(input.price_min, input.price_max);
}

/**
 * Memvalidasi field yang disertakan pada pembaruan parsial price rule.
 */
export function validatePartialPriceRuleInput(
  input: Partial<PriceRuleInput>
): string | null {
  if (input.class_id !== undefined && !input.class_id.trim()) {
    return "Klasifikasi wajib dipilih.";
  }
  if (input.name !== undefined && !input.name.trim()) {
    return "Label rule wajib diisi.";
  }
  if (
    input.value !== undefined &&
    (!Number.isFinite(input.value) || input.value <= 0)
  ) {
    return "Nilai formula harus lebih dari 0.";
  }
  return validateBandBounds(
    input.price_min !== undefined ? input.price_min : null,
    input.price_max !== undefined ? input.price_max : null
  );
}

function validateBandBounds(
  priceMin: number | null,
  priceMax: number | null
): string | null {
  if (priceMin !== null && (!Number.isFinite(priceMin) || priceMin < 0)) {
    return "Harga minimum tidak boleh negatif.";
  }
  if (priceMax !== null && (!Number.isFinite(priceMax) || priceMax < 0)) {
    return "Harga maksimum tidak boleh negatif.";
  }
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
    return "Band harga tidak valid: harga min harus lebih kecil atau sama dengan max.";
  }
  return null;
}

export interface ProductMarkupResolution {
  basePrice: number;
  displayPrice: number;
  delta: number;
  hasClass: boolean;
  className: string | null;
  matchedRule: PriceRule | null;
  source: "backend" | "simulated" | "base";
}

/**
 * Mengelompokkan rule aktif (`enabled === true`) berdasarkan `class_id`.
 */
export function buildActiveRulesByClassMap(
  rules: PriceRule[]
): Map<string, PriceRule[]> {
  const map = new Map<string, PriceRule[]>();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const list = map.get(rule.class_id);
    if (list) list.push(rule);
    else map.set(rule.class_id, [rule]);
  }
  return map;
}

/**
 * Menentukan harga jual hasil markup (`display_price`) untuk tampilan tabel produk admin.
 * Memprioritaskan `product.display_price` dari backend bila tersedia, lalu fallback ke
 * simulasi lokal berdasarkan `product.class_id` dan daftar rule aktif.
 */
export function resolveProductMarkupPrice(
  product: Pick<Product, "price" | "display_price" | "class_id" | "class_name">,
  rulesByClass: Map<string, PriceRule[]>,
  classesById?: Map<string, ProductClass>
): ProductMarkupResolution {
  const basePrice = Number(product.price) || 0;
  const classId = product.class_id || null;
  const className =
    product.class_name || (classId ? classesById?.get(classId)?.name ?? null : null);

  if (product.display_price !== undefined && product.display_price !== null) {
    const backendDisplay = Number(product.display_price);
    if (Number.isFinite(backendDisplay)) {
      const rules = classId ? rulesByClass.get(classId) ?? [] : [];
      const sim = rules.length > 0 ? simulateDisplayPrice(basePrice, rules) : null;
      return {
        basePrice,
        displayPrice: backendDisplay,
        delta: backendDisplay - basePrice,
        hasClass: Boolean(classId),
        className,
        matchedRule: sim?.via ?? null,
        source: "backend",
      };
    }
  }

  if (classId) {
    const rules = rulesByClass.get(classId) ?? [];
    const sim = simulateDisplayPrice(basePrice, rules);
    return {
      basePrice,
      displayPrice: sim.out,
      delta: sim.out - basePrice,
      hasClass: true,
      className,
      matchedRule: sim.via,
      source: sim.via ? "simulated" : "base",
    };
  }

  return {
    basePrice,
    displayPrice: basePrice,
    delta: 0,
    hasClass: false,
    className: null,
    matchedRule: null,
    source: "base",
  };
}
