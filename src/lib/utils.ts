import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { JAKARTA_OFFSET_MS, MONTHS_ID } from "@/constants/date";
import {
  PRODUCT_SKU_MAX_LENGTH,
  PRODUCT_SKU_PREFIX,
  PRODUCT_SKU_RANDOM_CHARSET,
  PRODUCT_SKU_REGEX,
} from "@/constants/product";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateWIB(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  const wib = new Date(d.getTime() + JAKARTA_OFFSET_MS);
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mm = MONTHS_ID[wib.getUTCMonth()];
  const yyyy = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const min = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${dd} ${mm} ${yyyy}, ${hh}:${min}`;
}

export function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-") // Replace spaces with -
    .replace(/[^\w\-]+/g, "") // Remove all non-word chars
    .replace(/\-\-+/g, "-") // Replace multiple - with single -
    .replace(/^-+/, "") // Trim - from start of text
    .replace(/-+$/, ""); // Trim - from end of text
}

export function sanitizeProductSkuInput(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").slice(0, PRODUCT_SKU_MAX_LENGTH);
}

export function isValidProductSku(sku?: string | null): boolean {
  if (!sku) return true;
  const trimmed = sku.trim();
  if (!trimmed) return true;
  return (
    trimmed.length <= PRODUCT_SKU_MAX_LENGTH &&
    PRODUCT_SKU_REGEX.test(trimmed)
  );
}

export function generateProductSku(
  prefix = PRODUCT_SKU_PREFIX,
  randomLength = 4
): string {
  let suffix = "";
  for (let i = 0; i < randomLength; i++) {
    const idx = Math.floor(Math.random() * PRODUCT_SKU_RANDOM_CHARSET.length);
    suffix += PRODUCT_SKU_RANDOM_CHARSET[idx];
  }
  return `${prefix}${suffix}`.slice(0, PRODUCT_SKU_MAX_LENGTH);
}

