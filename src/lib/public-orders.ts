import type { OrderStatusEventOut } from "@/app/actions/orders";
import {
  normalizeOrderPayment,
  normalizeOrderPaymentReversal,
  type OrderPaymentItem,
  type OrderPaymentReversalItem,
} from "@/lib/payment-utils";

export interface PublicOrderTrackItem {
  id: string;
  name: string;
  qty: number;
  unit_price: number;
  subtotal?: number;
  line_type?: "item" | "reversal" | string;
  reverses_item_id?: string | null;
  line_notes?: string | null;
}

export interface PublicOrderTrackExternal {
  id: string;
  deskripsi: string;
  price: number;
  line_type?: "cost" | "reversal" | string;
  reverses_line_id?: string | null;
}

export interface PublicOrderTrackData {
  id?: string;
  code: string;
  batch_id?: string | null;
  batch_title?: string | null;
  customer_name_masked?: string | null;
  customer_name?: string | null;
  pic_name?: string | null;
  current_status_code?: string | null;
  current_status_name?: string | null;
  status_code?: string | null;
  status_name?: string | null;
  total_amount: number;
  is_voided?: boolean;
  created_at: string;
  updated_at?: string | null;
  items?: PublicOrderTrackItem[];
  external_costs?: PublicOrderTrackExternal[];
  status_events?: OrderStatusEventOut[];
  payments?: OrderPaymentItem[];
  payment_reversals?: OrderPaymentReversalItem[];
}

export interface PublicOrderTrackResult {
  success: boolean;
  data?: PublicOrderTrackData;
  error?: string;
  status?: number;
}

/**
 * Menormalkan kode/ID order dengan memangkas spasi di awal & akhir.
 * Case dipertahankan karena kode order & UUID di backend bersifat case-sensitive.
 */
export function normalizeOrderCode(raw: string): string {
  return raw.trim();
}

/**
 * Menyaring input 4 digit terakhir nomor HP agar hanya berisi maksimal 4 angka.
 */
export function sanitizePhoneLast4(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 4);
}

/**
 * Validasi dasar kode order atau UUID (3-64 karakter: huruf, angka, strip, underscore).
 */
export function isValidOrderCode(code: string): boolean {
  const normalized = normalizeOrderCode(code);
  return (
    normalized.length >= 3 &&
    normalized.length <= 64 &&
    /^[A-Za-z0-9_-]+$/.test(normalized)
  );
}

/**
 * Validasi 4 digit terakhir nomor HP/WA (tepat 4 digit angka).
 */
export function isValidPhoneLast4(phoneLast4: string): boolean {
  return /^\d{4}$/.test(phoneLast4.trim());
}

/**
 * Menghitung ringkasan subtotal item, biaya external, dan grand total dari data order publik.
 */
export function computePublicOrderSummary(order: PublicOrderTrackData): {
  itemsTotal: number;
  externalsTotal: number;
  grandTotal: number;
} {
  const items = Array.isArray(order.items) ? order.items : [];
  const externals = Array.isArray(order.external_costs)
    ? order.external_costs
    : [];

  const itemsTotal = items.reduce(
    (sum, item) => sum + (Number(item.subtotal ?? item.qty * item.unit_price) || 0),
    0
  );
  const externalsTotal = externals.reduce(
    (sum, ext) => sum + (Number(ext.price) || 0),
    0
  );

  const hasExplicitTotal =
    order.total_amount !== null &&
    order.total_amount !== undefined &&
    Number.isFinite(Number(order.total_amount));

  return {
    itemsTotal,
    externalsTotal,
    grandTotal: hasExplicitTotal
      ? Number(order.total_amount)
      : itemsTotal + externalsTotal,
  };
}

/**
 * Membangun URL tracking order siap bagikan ke customer.
 */
export function buildTrackOrderUrl(code: string, origin?: string): string {
  const normalized = normalizeOrderCode(code);
  const base = (
    origin ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${base}/track?code=${encodeURIComponent(normalized)}`;
}

/**
 * Menyaring response order publik agar field internal (pic_id, actor_id, actor_email,
 * customer_phone, dll.) tidak pernah diteruskan ke browser customer.
 */
export function sanitizePublicOrderTrackData(
  raw: PublicOrderTrackData
): PublicOrderTrackData {
  return {
    code: raw.code,
    ...(raw.batch_title != null && raw.batch_title !== ""
      ? { batch_title: raw.batch_title }
      : {}),
    ...(raw.customer_name_masked != null
      ? { customer_name_masked: raw.customer_name_masked }
      : {}),
    ...(raw.customer_name != null ? { customer_name: raw.customer_name } : {}),
    ...(raw.current_status_code != null
      ? { current_status_code: raw.current_status_code }
      : {}),
    ...(raw.current_status_name != null
      ? { current_status_name: raw.current_status_name }
      : {}),
    ...(raw.status_code != null ? { status_code: raw.status_code } : {}),
    ...(raw.status_name != null ? { status_name: raw.status_name } : {}),
    total_amount: Number(raw.total_amount) || 0,
    is_voided: Boolean(raw.is_voided),
    created_at: raw.created_at,
    ...(raw.updated_at != null ? { updated_at: raw.updated_at } : {}),
    items: Array.isArray(raw.items)
      ? raw.items.map((item) => ({
          id: item.id,
          name: item.name,
          qty: item.qty,
          unit_price: item.unit_price,
          ...(item.subtotal != null ? { subtotal: item.subtotal } : {}),
          ...(item.line_type != null ? { line_type: item.line_type } : {}),
          ...(item.reverses_item_id != null
            ? { reverses_item_id: item.reverses_item_id }
            : {}),
          ...(item.line_notes != null ? { line_notes: item.line_notes } : {}),
        }))
      : [],
    external_costs: Array.isArray(raw.external_costs)
      ? raw.external_costs.map((ext) => ({
          id: ext.id,
          deskripsi: ext.deskripsi,
          price: ext.price,
          ...(ext.line_type != null ? { line_type: ext.line_type } : {}),
          ...(ext.reverses_line_id != null
            ? { reverses_line_id: ext.reverses_line_id }
            : {}),
        }))
      : [],
    status_events: Array.isArray(raw.status_events)
      ? raw.status_events.map((ev) => ({
          id: ev.id,
          ...(ev.status_code != null ? { status_code: ev.status_code } : {}),
          ...(ev.status_name_snapshot != null
            ? { status_name_snapshot: ev.status_name_snapshot }
            : {}),
          ...(ev.status_name != null ? { status_name: ev.status_name } : {}),
          ...(ev.note != null ? { note: ev.note } : {}),
          ...(ev.at != null ? { at: ev.at } : {}),
          ...(ev.created_at != null ? { created_at: ev.created_at } : {}),
        }))
      : [],
    payments: Array.isArray(raw.payments)
      ? raw.payments.map((p) => {
          const item = normalizeOrderPayment(p);
          return {
            id: item.id,
            order_id: item.order_id,
            ...(item.order_code ? { order_code: item.order_code } : {}),
            ...(item.payment_type_label
              ? { payment_type_label: item.payment_type_label }
              : {}),
            ...(item.bank_name ? { bank_name: item.bank_name } : {}),
            ...(item.bank_code ? { bank_code: item.bank_code } : {}),
            ...(item.account_name ? { account_name: item.account_name } : {}),
            ...(item.account_number
              ? { account_number: item.account_number }
              : {}),
            amount: item.amount,
            ...(item.image_url ? { image_url: item.image_url } : {}),
            approval_status: item.approval_status,
            ...(item.approval_note ? { approval_note: item.approval_note } : {}),
            ...(item.created_at ? { created_at: item.created_at } : {}),
          };
        })
      : [],
    payment_reversals: Array.isArray(raw.payment_reversals)
      ? raw.payment_reversals.map((r) => {
          const item = normalizeOrderPaymentReversal(r);
          return {
            id: item.id,
            order_id: item.order_id,
            ...(item.bank_name ? { bank_name: item.bank_name } : {}),
            ...(item.bank_code ? { bank_code: item.bank_code } : {}),
            bank_account_name: item.bank_account_name,
            bank_account_number: item.bank_account_number,
            amount: item.amount,
            ...(item.url_image ? { url_image: item.url_image } : {}),
            ...(item.note ? { note: item.note } : {}),
            ...(item.created_at ? { created_at: item.created_at } : {}),
          };
        })
      : [],
  };
}

/**
 * Memanggil same-origin proxy `/api/public/orders/track` untuk melacak order customer.
 */
export async function trackPublicOrder(
  code: string,
  phoneLast4: string
): Promise<PublicOrderTrackResult> {
  const normalizedCode = normalizeOrderCode(code);
  const cleanLast4 = sanitizePhoneLast4(phoneLast4);

  if (!isValidOrderCode(normalizedCode)) {
    return {
      success: false,
      status: 400,
      error: "Format kode order tidak valid. Contoh: FP-20261207-001.",
    };
  }

  if (!isValidPhoneLast4(cleanLast4)) {
    return {
      success: false,
      status: 400,
      error: "Masukkan tepat 4 digit terakhir nomor HP/WhatsApp Anda.",
    };
  }

  try {
    const res = await fetch("/api/public/orders/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: normalizedCode,
        phone_last4: cleanLast4,
      }),
      cache: "no-store",
    });

    let payload: {
      success?: boolean;
      data?: PublicOrderTrackData;
      error?: { message?: string } | string;
    } | null = null;

    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (res.ok && payload?.success && payload.data) {
      return {
        success: true,
        status: res.status,
        data: payload.data,
      };
    }

    const apiErrorMessage =
      typeof payload?.error === "string"
        ? payload.error
        : payload?.error?.message;

    if (res.status === 429) {
      return {
        success: false,
        status: 429,
        error:
          apiErrorMessage ||
          "Terlalu banyak percobaan. Silakan tunggu 1 menit lalu coba lagi.",
      };
    }

    if (res.status === 404) {
      return {
        success: false,
        status: 404,
        error:
          apiErrorMessage ||
          "Order tidak ditemukan atau 4 digit terakhir nomor HP tidak cocok.",
      };
    }

    return {
      success: false,
      status: res.status,
      error:
        apiErrorMessage ||
        "Layanan pelacakan order sedang tidak tersedia. Silakan coba lagi nanti.",
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server. Periksa koneksi internet Anda.",
    };
  }
}
