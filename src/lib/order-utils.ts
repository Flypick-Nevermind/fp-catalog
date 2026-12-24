import type {
  OrderExternalOut,
  OrderItemOut,
  OrderOut,
} from "@/app/actions/orders";
import type { OrderStatusItem } from "@/app/actions/order-statuses";
import { formatIDR } from "@/lib/utils";

/**
 * Resolve human-readable status label for an order, falling back through
 * status_name -> status_code/current_status/status/current_status_id lookup.
 */
export function resolveOrderStatusLabel(
  order: Pick<
    OrderOut,
    | "current_status_name"
    | "current_status_code"
    | "status_name"
    | "status_code"
    | "current_status"
    | "status"
    | "current_status_id"
  >,
  statuses: OrderStatusItem[]
): string {
  if (order.current_status_name) return order.current_status_name;
  if (order.status_name) return order.status_name;

  const candidates = [
    order.current_status_code,
    order.status_code,
    order.current_status,
    order.status,
    order.current_status_id,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const candidate of candidates) {
    const found = statuses.find(
      (s) => s.code === candidate || s.id === candidate
    );
    if (found) return found.name;
  }

  return (
    order.current_status_code ||
    order.status_code ||
    order.current_status ||
    order.status ||
    "-"
  );
}

/**
 * Resolve the status `code` matching one of the available `statuses` options,
 * so controlled `<select>` state always matches a rendered `<option value={s.code}>`.
 */
export function resolveOrderStatusCode(
  order: Pick<
    OrderOut,
    | "current_status_code"
    | "status_code"
    | "current_status"
    | "status"
    | "current_status_id"
  >,
  statuses: OrderStatusItem[]
): string {
  const candidates = [
    order.current_status_code,
    order.status_code,
    order.current_status,
    order.status,
    order.current_status_id,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const candidate of candidates) {
    const found = statuses.find(
      (s) => s.code === candidate || s.id === candidate
    );
    if (found) return found.code;
  }

  return statuses[0]?.code || "";
}

/**
 * Calculate remaining reversible quantity per original order item.
 * Handles reversal rows regardless of whether backend returns negative or positive qty.
 */
export function calculateItemRemainingMap(
  items: OrderItemOut[]
): Map<string, number> {
  const map = new Map<string, number>();

  for (const it of items) {
    const isReversal = it.line_type === "reversal" || it.qty < 0;
    if (!isReversal && it.qty > 0) {
      map.set(it.id, (map.get(it.id) ?? 0) + it.qty);
    } else if (it.reverses_item_id) {
      map.set(
        it.reverses_item_id,
        (map.get(it.reverses_item_id) ?? 0) - Math.abs(it.qty)
      );
    }
  }

  map.forEach((value, key) => {
    map.set(key, Math.max(0, value));
  });

  return map;
}

/**
 * Calculate remaining reversible nominal per original external cost row.
 * Handles reversal rows regardless of whether backend returns negative or positive price.
 */
export function calculateExternalRemainingMap(
  externals: OrderExternalOut[]
): Map<string, number> {
  const map = new Map<string, number>();

  for (const ex of externals) {
    const isReversal = ex.line_type === "reversal" || ex.price < 0;
    if (!isReversal && ex.price > 0) {
      map.set(ex.id, (map.get(ex.id) ?? 0) + ex.price);
    } else if (ex.reverses_line_id) {
      map.set(
        ex.reverses_line_id,
        (map.get(ex.reverses_line_id) ?? 0) - Math.abs(ex.price)
      );
    }
  }

  map.forEach((value, key) => {
    map.set(key, Math.max(0, value));
  });

  return map;
}

/**
 * Returns true only for valid http:// or https:// URLs (prevents javascript: XSS in href).
 */
export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export type OrderItemPricingMode = "cny" | "idr";

export interface OrderItemPayloadInput {
  name: string;
  link?: string;
  line_notes?: string;
  qty: number;
  pricing_mode?: OrderItemPricingMode;
  unit_price?: number;
  yuan_price?: number;
}

export interface OrderItemApiPayload {
  name: string;
  qty: number;
  unit_price?: number;
  yuan_price?: number;
  link?: string;
  line_notes?: string;
}

/**
 * Mengestimasi nominal IDR dari harga Yuan menggunakan kurs aktif.
 */
export function estimateIdrFromYuan(
  yuan: number,
  activeRate?: number | null
): number {
  if (!Number.isFinite(yuan) || yuan <= 0) return 0;
  if (!activeRate || !Number.isFinite(activeRate) || activeRate <= 0) return 0;
  return Math.round(yuan * activeRate);
}

/**
 * Memformat angka Yuan (CNY) untuk tampilan admin (mis. ¥100 atau ¥12,5).
 */
export function formatCNY(yuan: number): string {
  if (!Number.isFinite(yuan)) return "¥0";
  return `¥${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(yuan)}`;
}

/**
 * Membentuk URL katalog publik Flypick untuk item yang diambil dari katalog.
 */
export function buildCatalogProductUrl(
  slug: string,
  origin?: string | null,
  variantId?: string | null
): string {
  const cleanOrigin = (origin || "").replace(/\/+$/, "");
  const path = `/product/${encodeURIComponent(slug)}`;
  const query = variantId ? `?variant=${encodeURIComponent(variantId)}` : "";
  return `${cleanOrigin}${path}${query}`;
}

/**
 * Memvalidasi dan membentuk payload item order (mendukung mode CNY maupun IDR).
 */
export function validateAndBuildOrderItemPayload(
  item: OrderItemPayloadInput,
  options?: { itemLabelPrefix?: string }
):
  | { ok: true; payload: OrderItemApiPayload }
  | { ok: false; error: string } {
  const name = item.name.trim();
  const qty = Math.trunc(Number(item.qty));
  const link = item.link?.trim() || "";
  const lineNotes = item.line_notes?.trim() || "";
  const prefix = options?.itemLabelPrefix;

  if (!name) {
    return {
      ok: false,
      error: prefix
        ? "Nama setiap item wajib diisi."
        : "Nama item wajib diisi.",
    };
  }
  if (!Number.isFinite(qty) || qty < 1) {
    return {
      ok: false,
      error: prefix ? `Qty item "${name}" minimal 1.` : "Qty minimal 1.",
    };
  }

  if (link) {
    try {
      const u = new URL(link);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return {
          ok: false,
          error: prefix
            ? `Link item "${name}" harus diawali http:// atau https://.`
            : "Link item harus diawali http:// atau https://.",
        };
      }
    } catch {
      return {
        ok: false,
        error: prefix
          ? `Link item "${name}" bukan URL yang valid.`
          : "Format URL link item tidak valid.",
      };
    }
  }

  const mode: OrderItemPricingMode =
    item.pricing_mode ??
    (item.yuan_price !== undefined &&
    item.yuan_price !== null &&
    Number(item.yuan_price) > 0
      ? "cny"
      : "idr");

  if (mode === "cny") {
    const rawYuan = Number(item.yuan_price);
    if (!Number.isFinite(rawYuan) || rawYuan <= 0) {
      return {
        ok: false,
        error: prefix
          ? `Harga Yuan item "${name}" harus lebih dari 0.`
          : "Harga Yuan harus lebih dari 0.",
      };
    }
    const cleanYuan = Math.round(rawYuan * 100) / 100;
    return {
      ok: true,
      payload: {
        name,
        qty,
        yuan_price: cleanYuan,
        ...(link ? { link } : {}),
        ...(lineNotes ? { line_notes: lineNotes } : {}),
      },
    };
  }

  const unitPrice = Math.trunc(Number(item.unit_price));
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    return {
      ok: false,
      error: prefix
        ? `Harga satuan item "${name}" tidak boleh negatif.`
        : "Harga satuan tidak boleh negatif.",
    };
  }

  return {
    ok: true,
    payload: {
      name,
      qty,
      unit_price: unitPrice,
      ...(link ? { link } : {}),
      ...(lineNotes ? { line_notes: lineNotes } : {}),
    },
  };
}

/**
 * Menghitung total modal Yuan (CNY) bersih dari daftar item order (memperhitungkan reversal).
 * Mengembalikan null bila tidak ada item yang memiliki `yuan_price`.
 */
export function calculateOrderItemsYuanTotal(
  items: OrderItemOut[]
): number | null {
  let hasYuanItem = false;
  let total = 0;

  for (const item of items) {
    if (typeof item.yuan_price !== "number" || !Number.isFinite(item.yuan_price)) {
      continue;
    }
    hasYuanItem = true;
    const isReversal = item.line_type === "reversal" || item.qty < 0;
    const signedQty = isReversal ? -Math.abs(item.qty) : item.qty;
    total += signedQty * Math.abs(item.yuan_price);
  }

  if (!hasYuanItem) return null;
  return Math.max(0, Math.round(total * 100) / 100);
}

export type OrderItemSourceKind =
  | "catalog"
  | "external_request"
  | "manual_idr";

export interface OrderItemSourceInfo {
  kind: OrderItemSourceKind;
  badgeLabel: string;
  linkLabel: string;
}

const SUPPLIER_DOMAIN_LABELS: Array<{
  domains: string[];
  badgeLabel: string;
  linkLabel: string;
}> = [
  {
    domains: ["taobao.com", "tmall.com"],
    badgeLabel: "Request Taobao",
    linkLabel: "Buka Link Taobao",
  },
  {
    domains: ["yangkeduo.com", "pinduoduo.com", "pdd.com"],
    badgeLabel: "Request PDD",
    linkLabel: "Buka Link PDD",
  },
  {
    domains: ["1688.com"],
    badgeLabel: "Request 1688",
    linkLabel: "Buka Link 1688",
  },
];

function matchesHostOrSubdomain(hostname: string, rootDomain: string): boolean {
  return hostname === rootDomain || hostname.endsWith(`.${rootDomain}`);
}

/**
 * Mengidentifikasi sumber item order untuk badge admin (/admin/orders/[id]):
 * Katalog Flypick vs Request PDD/Taobao/1688 vs Manual IDR.
 */
export function resolveOrderItemSourceInfo(
  item: Pick<OrderItemOut, "link" | "yuan_price">
): OrderItemSourceInfo {
  const rawLink = item.link?.trim();
  if (rawLink && isSafeHttpUrl(rawLink)) {
    try {
      const parsed = new URL(rawLink);
      const hostname = parsed.hostname.toLowerCase();
      if (parsed.pathname.startsWith("/product/")) {
        return {
          kind: "catalog",
          badgeLabel: "Katalog Flypick",
          linkLabel: "Lihat Produk Katalog",
        };
      }
      for (const entry of SUPPLIER_DOMAIN_LABELS) {
        if (entry.domains.some((d) => matchesHostOrSubdomain(hostname, d))) {
          return {
            kind: "external_request",
            badgeLabel: entry.badgeLabel,
            linkLabel: entry.linkLabel,
          };
        }
      }
    } catch {
      // Fallback di bawah bila parsing gagal
    }
  }

  if (typeof item.yuan_price === "number" && Number.isFinite(item.yuan_price)) {
    return {
      kind: "external_request",
      badgeLabel: "Request Luar (CNY)",
      linkLabel: "Link Referensi",
    };
  }

  return {
    kind: "manual_idr",
    badgeLabel: "Manual IDR",
    linkLabel: "Link Referensi",
  };
}

export const EXTERNAL_COST_PRESETS = [
  "Ongkir China - Indonesia",
  "Packing Tambahan",
] as const;

/**
 * Menyusun ringkasan tagihan Pembayaran 1 (Barang) & Pembayaran 2 (Ongkir)
 * siap kirim ke WhatsApp customer oleh tim CS.
 */
export function buildOrderWhatsAppSummary(
  order: Pick<
    OrderOut,
    "code" | "customer_name" | "batch_title" | "items" | "external_costs" | "total_amount"
  >,
  trackUrl?: string
): string {
  const items = order.items || [];
  const externals = order.external_costs || [];

  const itemsTotal = items.reduce(
    (sum, item) => sum + (item.subtotal ?? item.qty * item.unit_price),
    0
  );
  const externalsTotal = externals.reduce((sum, ext) => sum + ext.price, 0);
  const grandTotal =
    Number.isFinite(Number(order.total_amount)) &&
    order.total_amount !== null &&
    order.total_amount !== undefined
      ? Number(order.total_amount)
      : itemsTotal + externalsTotal;

  const lines: string[] = [
    `Halo Kak ${order.customer_name || ""}, berikut rincian order *${order.code}*${
      order.batch_title ? ` (${order.batch_title})` : ""
    }:`,
    "",
    "*Pembayaran 1 — Rincian Barang:*",
  ];

  if (items.length === 0) {
    lines.push("- (Belum ada item)");
  } else {
    items.forEach((item, idx) => {
      const sub = item.subtotal ?? item.qty * item.unit_price;
      const isReversal = item.line_type === "reversal" || item.qty < 0;
      const prefix = isReversal ? "Koreksi " : "";
      lines.push(
        `${idx + 1}. ${prefix}${item.name} (${item.qty}x ${formatIDR(
          item.unit_price
        )}) = ${formatIDR(sub)}`
      );
    });
  }
  lines.push(`*Subtotal Pembayaran 1 (Barang): ${formatIDR(itemsTotal)}*`);
  lines.push("");
  lines.push("*Pembayaran 2 — Ongkir China–Indonesia & Tambahan:*");

  if (externals.length === 0) {
    lines.push("- _Menunggu info berat / ongkir_");
  } else {
    externals.forEach((ext) => {
      const isReversal = ext.line_type === "reversal" || ext.price < 0;
      lines.push(
        `- ${isReversal ? "Koreksi " : ""}${ext.deskripsi}: ${formatIDR(ext.price)}`
      );
    });
    lines.push(`*Subtotal Pembayaran 2 (Ongkir): ${formatIDR(externalsTotal)}*`);
  }

  lines.push("");
  lines.push(`*Total Keseluruhan: ${formatIDR(grandTotal)}*`);

  if (trackUrl) {
    lines.push("");
    lines.push(`Lacak status & rincian lengkap: ${trackUrl}`);
  }

  return lines.join("\n");
}

export interface GroupedReversalEntry<T> {
  row: T;
  isReversal: boolean;
  isGroupedChild: boolean;
  originalRowNumber: number | null;
  reversedTotal: number;
  targetLabel?: string;
}

/**
 * Mengelompokkan baris reversal langsung tepat di bawah baris asal yang dikoreksi,
 * agar tampilan rapi tanpa terpisah oleh baris lain dan bisa menghilangkan garis pemisah di antaranya.
 */
export function groupLinesWithReversals<
  T extends {
    id: string;
    name?: string;
    deskripsi?: string;
    line_type?: string | null;
  }
>(
  rows: T[],
  options: {
    getSignedAmount: (row: T) => number;
    getTargetId: (row: T) => string | null | undefined;
  }
): Array<GroupedReversalEntry<T>> {
  const originals: T[] = [];
  const reversalsByTargetId = new Map<string, T[]>();
  const orphanReversals: T[] = [];
  const reversedTotalByTargetId = new Map<string, number>();
  const rowById = new Map<string, T>();

  for (const row of rows) {
    rowById.set(row.id, row);
  }

  for (const row of rows) {
    const amount = options.getSignedAmount(row);
    const isReversal = row.line_type === "reversal" || amount < 0;
    if (!isReversal) {
      originals.push(row);
      continue;
    }

    const targetId = options.getTargetId(row);
    if (targetId && rowById.has(targetId)) {
      const list = reversalsByTargetId.get(targetId) || [];
      list.push(row);
      reversalsByTargetId.set(targetId, list);
      reversedTotalByTargetId.set(
        targetId,
        (reversedTotalByTargetId.get(targetId) ?? 0) + Math.abs(amount)
      );
    } else {
      orphanReversals.push(row);
    }
  }

  const result: Array<GroupedReversalEntry<T>> = [];

  originals.forEach((orig, idx) => {
    const origNum = idx + 1;
    result.push({
      row: orig,
      isReversal: false,
      isGroupedChild: false,
      originalRowNumber: origNum,
      reversedTotal: reversedTotalByTargetId.get(orig.id) ?? 0,
    });

    const childReversals = reversalsByTargetId.get(orig.id) || [];
    const targetTitle = orig.name || orig.deskripsi || "";
    for (const rev of childReversals) {
      result.push({
        row: rev,
        isReversal: true,
        isGroupedChild: true,
        originalRowNumber: origNum,
        reversedTotal: 0,
        targetLabel: targetTitle
          ? `Koreksi untuk #${origNum} · ${targetTitle}`
          : undefined,
      });
    }
  });

  for (const rev of orphanReversals) {
    const targetTitle = rev.name || rev.deskripsi || "";
    result.push({
      row: rev,
      isReversal: true,
      isGroupedChild: false,
      originalRowNumber: null,
      reversedTotal: 0,
      targetLabel: targetTitle ? `Koreksi untuk ${targetTitle}` : undefined,
    });
  }

  return result;
}
