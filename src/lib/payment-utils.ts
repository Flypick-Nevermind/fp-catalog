import { isSafeHttpUrl } from "@/lib/order-utils";
import { formatIDR } from "@/lib/utils";

export type OrderPaymentApprovalState =
  | "waiting_payment"
  | "waiting_approval"
  | "approve"
  | "reject"
  | "cancel";

export interface BankItem {
  id: string;
  bank_name: string;
  bank_code: string;
  bank_desc?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BankAccountItem {
  id: string;
  bank_id: string;
  bank_name?: string | null;
  bank_code?: string | null;
  account_name: string;
  account_number: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OrderPaymentTypeItem {
  id: string;
  payment_type: string;
  payment_type_desc?: string | null;
  is_delete?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OrderPaymentItem {
  id: string;
  order_id: string;
  order_code?: string | null;
  order_payment_type_id?: string | null;
  payment_type_label?: string | null;
  bank_account_id?: string | null;
  bank_name?: string | null;
  bank_code?: string | null;
  account_name?: string | null;
  account_number?: string | null;
  amount: number;
  image_url?: string | null;
  approval_status: string;
  approval_note?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OrderPaymentReversalItem {
  id: string;
  order_id: string;
  bank_id?: string | null;
  bank_name?: string | null;
  bank_code?: string | null;
  bank_account_name: string;
  bank_account_number: string;
  amount: number;
  url_image?: string | null;
  note?: string | null;
  created_at?: string;
}

export interface PaymentStatusBadgeInfo {
  tone: "success" | "warning" | "info" | "danger" | "neutral";
  label: string;
  normalized: OrderPaymentApprovalState | "unknown";
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

export function extractArrayPayload(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const obj = asRecord(raw);
  if (!obj) return [];
  for (const key of [
    "items",
    "data",
    "rows",
    "payments",
    "reversals",
    "banks",
    "bank_accounts",
    "types",
  ]) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}

function pickStr(
  obj: Record<string, unknown> | null,
  ...keys: string[]
): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim() !== "") {
      return val.trim();
    }
  }
  return null;
}

function pickNum(
  obj: Record<string, unknown> | null,
  ...keys: string[]
): number {
  if (!obj) return 0;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      return Math.trunc(val);
    }
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return Math.trunc(parsed);
    }
  }
  return 0;
}

export function normalizeBank(raw: unknown): BankItem {
  const obj = asRecord(raw);
  return {
    id: pickStr(obj, "id") || "",
    bank_name: pickStr(obj, "bank_name", "name") || "",
    bank_code: pickStr(obj, "bank_code", "code") || "",
    bank_desc: pickStr(obj, "bank_desc", "description"),
    created_at: pickStr(obj, "created_at") || undefined,
    updated_at: pickStr(obj, "updated_at") || undefined,
  };
}

export function normalizeBankAccount(raw: unknown): BankAccountItem {
  const obj = asRecord(raw);
  const bankObj = asRecord(obj?.bank);
  return {
    id: pickStr(obj, "id") || "",
    bank_id: pickStr(obj, "bank_id") || pickStr(bankObj, "id") || "",
    bank_name: pickStr(obj, "bank_name") || pickStr(bankObj, "bank_name", "name"),
    bank_code: pickStr(obj, "bank_code") || pickStr(bankObj, "bank_code", "code"),
    account_name: pickStr(obj, "account_name") || "",
    account_number: pickStr(obj, "account_number") || "",
    is_active: Boolean(obj?.is_active),
    created_at: pickStr(obj, "created_at") || undefined,
    updated_at: pickStr(obj, "updated_at") || undefined,
  };
}

export function normalizeOrderPaymentType(raw: unknown): OrderPaymentTypeItem {
  const obj = asRecord(raw);
  return {
    id: pickStr(obj, "id") || "",
    payment_type: pickStr(obj, "payment_type", "label", "name") || "",
    payment_type_desc: pickStr(obj, "payment_type_desc", "description"),
    is_delete: Boolean(obj?.is_delete),
    created_at: pickStr(obj, "created_at") || undefined,
    updated_at: pickStr(obj, "updated_at") || undefined,
  };
}

export function normalizeOrderPayment(raw: unknown): OrderPaymentItem {
  const obj = asRecord(raw);
  const typeObj =
    asRecord(obj?.order_payment_type) || asRecord(obj?.payment_type);
  const acctObj = asRecord(obj?.bank_account);
  const bankObj = asRecord(obj?.bank) || asRecord(acctObj?.bank);
  const orderObj = asRecord(obj?.order);

  return {
    id: pickStr(obj, "id") || "",
    order_id: pickStr(obj, "order_id") || pickStr(orderObj, "id") || "",
    order_code: pickStr(obj, "order_code") || pickStr(orderObj, "code"),
    order_payment_type_id:
      pickStr(obj, "order_payment_type_id", "payment_type_id") ||
      pickStr(typeObj, "id"),
    payment_type_label:
      pickStr(obj, "payment_type_label", "payment_type_name") ||
      (typeof obj?.payment_type === "string" ? obj.payment_type : null) ||
      pickStr(typeObj, "payment_type", "label", "name"),
    bank_account_id:
      pickStr(obj, "bank_account_id") || pickStr(acctObj, "id"),
    bank_name:
      pickStr(obj, "bank_name") ||
      pickStr(acctObj, "bank_name") ||
      pickStr(bankObj, "bank_name", "name"),
    bank_code:
      pickStr(obj, "bank_code") ||
      pickStr(acctObj, "bank_code") ||
      pickStr(bankObj, "bank_code", "code"),
    account_name:
      pickStr(obj, "account_name", "bank_account_name") ||
      pickStr(acctObj, "account_name"),
    account_number:
      pickStr(obj, "account_number", "bank_account_number") ||
      pickStr(acctObj, "account_number"),
    amount: pickNum(obj, "order_payment_amount", "amount"),
    image_url: pickStr(obj, "order_payment_image", "image_url", "url_image"),
    approval_status:
      pickStr(
        obj,
        "order_payment_approval",
        "approval_status",
        "approval",
        "status",
        "state"
      ) || "waiting_payment",
    approval_note: pickStr(
      obj,
      "order_payment_approval_note",
      "approval_note",
      "note"
    ),
    created_at: pickStr(obj, "created_at") || undefined,
    updated_at: pickStr(obj, "updated_at") || undefined,
  };
}

export function normalizeOrderPaymentReversal(
  raw: unknown
): OrderPaymentReversalItem {
  const obj = asRecord(raw);
  const bankObj = asRecord(obj?.bank);
  return {
    id: pickStr(obj, "id") || "",
    order_id: pickStr(obj, "order_id") || "",
    bank_id: pickStr(obj, "bank_id") || pickStr(bankObj, "id"),
    bank_name: pickStr(obj, "bank_name") || pickStr(bankObj, "bank_name", "name"),
    bank_code: pickStr(obj, "bank_code") || pickStr(bankObj, "bank_code", "code"),
    bank_account_name: pickStr(obj, "bank_account_name", "account_name") || "",
    bank_account_number:
      pickStr(obj, "bank_account_number", "account_number") || "",
    amount: pickNum(obj, "amount"),
    url_image: pickStr(obj, "url_image", "image_url"),
    note: pickStr(obj, "note"),
    created_at: pickStr(obj, "created_at") || undefined,
  };
}

export function resolvePaymentApprovalBadge(
  rawStatus?: string | null
): PaymentStatusBadgeInfo {
  const s = (rawStatus || "").trim().toLowerCase();
  if (s === "approve" || s === "approved" || s === "paid") {
    return { tone: "success", label: "Disetujui / Lunas", normalized: "approve" };
  }
  if (s === "waiting_approval") {
    return {
      tone: "info",
      label: "Menunggu Verifikasi",
      normalized: "waiting_approval",
    };
  }
  if (s === "waiting_payment") {
    return {
      tone: "warning",
      label: "Menunggu Pembayaran",
      normalized: "waiting_payment",
    };
  }
  if (s === "reject" || s === "rejected") {
    return { tone: "danger", label: "Ditolak", normalized: "reject" };
  }
  if (s === "cancel" || s === "cancelled" || s === "canceled") {
    return { tone: "neutral", label: "Dibatalkan", normalized: "cancel" };
  }
  return {
    tone: "neutral",
    label: rawStatus?.trim() || "Tidak Diketahui",
    normalized: "unknown",
  };
}

export function canApproveOrRejectOrderPayment(
  rawStatus?: string | null
): boolean {
  return resolvePaymentApprovalBadge(rawStatus).normalized === "waiting_approval";
}

export function canCancelOrderPayment(rawStatus?: string | null): boolean {
  const badge = resolvePaymentApprovalBadge(rawStatus);
  return (
    badge.normalized === "waiting_payment" ||
    badge.normalized === "waiting_approval"
  );
}

export function canUploadCustomerPaymentProof(
  rawStatus?: string | null
): boolean {
  return resolvePaymentApprovalBadge(rawStatus).normalized === "waiting_payment";
}

export const PAYMENT_STATUS_UPDATED_EVENT = "fp:payment-status-updated";

export function notifyPaymentStatusUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PAYMENT_STATUS_UPDATED_EVENT));
  }
}

export const ALL_ORDER_PAYMENT_APPROVAL_STATES: OrderPaymentApprovalState[] = [
  "waiting_approval",
  "waiting_payment",
  "approve",
  "reject",
  "cancel",
];

export function mergeAndSortOrderPayments(
  lists: OrderPaymentItem[][]
): OrderPaymentItem[] {
  const byId = new Map<string, OrderPaymentItem>();
  const noIdItems: OrderPaymentItem[] = [];

  for (const list of lists) {
    for (const item of list) {
      if (item.id) {
        if (!byId.has(item.id)) {
          byId.set(item.id, item);
        }
      } else {
        noIdItems.push(item);
      }
    }
  }

  return [...Array.from(byId.values()), ...noIdItems].sort((a, b) => {
    const ta = Date.parse(a.created_at || a.updated_at || "") || 0;
    const tb = Date.parse(b.created_at || b.updated_at || "") || 0;
    return tb - ta;
  });
}

export function canReviewOrderPayment(rawStatus?: string | null): boolean {
  return canCancelOrderPayment(rawStatus);
}

const ALLOWED_PROOF_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_PROOF_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
export const MAX_PAYMENT_PROOF_BYTES = 5 * 1024 * 1024;

export function validatePaymentProofFormat(file: {
  name?: string;
  type?: string;
}): { ok: true } | { ok: false; error: string } {
  const mime = (file.type || "").toLowerCase().trim();
  const name = (file.name || "").toLowerCase().trim();
  const hasAllowedExt = Array.from(ALLOWED_PROOF_EXTENSIONS).some((ext) =>
    name.endsWith(ext)
  );
  const hasAllowedMime = mime !== "" && ALLOWED_PROOF_MIME_TYPES.has(mime);

  if (!hasAllowedExt && !hasAllowedMime) {
    return {
      ok: false,
      error: "Format file harus .jpg, .jpeg, .png, atau .webp.",
    };
  }

  return { ok: true };
}

export function validatePaymentProofFile(file: {
  name?: string;
  type?: string;
  size?: number;
}): { ok: true } | { ok: false; error: string } {
  const size = Number(file.size ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "File gambar tidak valid atau kosong." };
  }
  if (size > MAX_PAYMENT_PROOF_BYTES) {
    return {
      ok: false,
      error: "Ukuran bukti pembayaran maksimal 5 MB.",
    };
  }

  return validatePaymentProofFormat(file);
}

export function computeOrderPaymentsSummary(
  orderTotal: number,
  payments: OrderPaymentItem[],
  reversals: OrderPaymentReversalItem[] = []
): {
  totalApprovedPaid: number;
  totalWaitingApproval: number;
  totalWaitingPayment: number;
  totalRefunded: number;
  netPaidAfterRefund: number;
  remainingDue: number;
} {
  let totalApprovedPaid = 0;
  let totalWaitingApproval = 0;
  let totalWaitingPayment = 0;

  for (const p of payments) {
    const amount = Math.max(0, Math.trunc(Number(p.amount) || 0));
    const badge = resolvePaymentApprovalBadge(p.approval_status);
    if (badge.normalized === "approve") {
      totalApprovedPaid += amount;
    } else if (badge.normalized === "waiting_approval") {
      totalWaitingApproval += amount;
    } else if (badge.normalized === "waiting_payment") {
      totalWaitingPayment += amount;
    }
  }

  const totalRefunded = reversals.reduce(
    (sum, r) => sum + Math.max(0, Math.trunc(Number(r.amount) || 0)),
    0
  );
  const netPaidAfterRefund = Math.max(0, totalApprovedPaid - totalRefunded);
  const cleanOrderTotal = Math.max(0, Math.trunc(Number(orderTotal) || 0));

  return {
    totalApprovedPaid,
    totalWaitingApproval,
    totalWaitingPayment,
    totalRefunded,
    netPaidAfterRefund,
    remainingDue: Math.max(0, cleanOrderTotal - netPaidAfterRefund),
  };
}

export function validateBankInput(input: {
  bank_name: string;
  bank_code: string;
  bank_desc?: string;
}):
  | { ok: true; payload: { bank_name: string; bank_code: string; bank_desc?: string } }
  | { ok: false; error: string } {
  const bank_name = input.bank_name.trim();
  const bank_code = input.bank_code.trim().toUpperCase();
  const bank_desc = input.bank_desc?.trim() || "";
  if (!bank_name) return { ok: false, error: "Nama bank wajib diisi." };
  if (!bank_code) return { ok: false, error: "Kode bank wajib diisi." };
  return {
    ok: true,
    payload: {
      bank_name,
      bank_code,
      ...(bank_desc ? { bank_desc } : {}),
    },
  };
}

export function validateBankAccountInput(input: {
  bank_id: string;
  account_name: string;
  account_number: string;
  is_active?: boolean;
}):
  | {
      ok: true;
      payload: {
        bank_id: string;
        account_name: string;
        account_number: string;
        is_active: boolean;
      };
    }
  | { ok: false; error: string } {
  const bank_id = input.bank_id.trim();
  const account_name = input.account_name.trim();
  const account_number = input.account_number.trim();
  if (!bank_id) return { ok: false, error: "Pilih bank terlebih dahulu." };
  if (!account_name) return { ok: false, error: "Nama pemilik rekening wajib diisi." };
  if (!account_number) return { ok: false, error: "Nomor rekening wajib diisi." };
  return {
    ok: true,
    payload: {
      bank_id,
      account_name,
      account_number,
      is_active: Boolean(input.is_active),
    },
  };
}

export function validateOrderPaymentTypeInput(input: {
  payment_type: string;
  payment_type_desc?: string;
}):
  | { ok: true; payload: { payment_type: string; payment_type_desc?: string } }
  | { ok: false; error: string } {
  const payment_type = input.payment_type.trim();
  const payment_type_desc = input.payment_type_desc?.trim() || "";
  if (!payment_type) {
    return { ok: false, error: "Nama tipe pembayaran wajib diisi." };
  }
  return {
    ok: true,
    payload: {
      payment_type,
      ...(payment_type_desc ? { payment_type_desc } : {}),
    },
  };
}

export function validateOrderPaymentCreateInput(input: {
  order_id: string;
  order_payment_type_id: string;
  bank_account_id: string;
  order_payment_amount: number;
  order_payment_image?: string;
  order_payment_approval_note?: string;
}):
  | {
      ok: true;
      payload: {
        order_id: string;
        order_payment_type_id: string;
        bank_account_id: string;
        order_payment_amount: number;
        order_payment_image?: string;
        order_payment_approval_note?: string;
      };
    }
  | { ok: false; error: string } {
  const order_id = input.order_id.trim();
  const order_payment_type_id = input.order_payment_type_id.trim();
  const bank_account_id = input.bank_account_id.trim();
  const amount = Math.trunc(Number(input.order_payment_amount));
  const image = input.order_payment_image?.trim() || "";
  const note = input.order_payment_approval_note?.trim() || "";

  if (!order_id) return { ok: false, error: "ID order tidak valid." };
  if (!order_payment_type_id) {
    return { ok: false, error: "Pilih tipe pembayaran terlebih dahulu." };
  }
  if (!bank_account_id) {
    return { ok: false, error: "Pilih rekening bank tujuan terlebih dahulu." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Nominal tagihan harus lebih dari Rp 0." };
  }
  if (image && !isSafeHttpUrl(image)) {
    return { ok: false, error: "URL bukti pembayaran tidak valid." };
  }

  return {
    ok: true,
    payload: {
      order_id,
      order_payment_type_id,
      bank_account_id,
      order_payment_amount: amount,
      ...(image ? { order_payment_image: image } : {}),
      ...(note ? { order_payment_approval_note: note } : {}),
    },
  };
}

export function validateOrderPaymentReversalInput(input: {
  order_id: string;
  bank_id: string;
  bank_account_name: string;
  bank_account_number: string;
  amount: number;
  url_image: string;
  note?: string;
}):
  | {
      ok: true;
      payload: {
        order_id: string;
        bank_id: string;
        bank_account_name: string;
        bank_account_number: string;
        amount: number;
        url_image: string;
        note?: string;
      };
    }
  | { ok: false; error: string } {
  const order_id = input.order_id.trim();
  const bank_id = input.bank_id.trim();
  const bank_account_name = input.bank_account_name.trim();
  const bank_account_number = input.bank_account_number.trim();
  const amount = Math.trunc(Number(input.amount));
  const url_image = input.url_image.trim();
  const note = input.note?.trim() || "";

  if (!order_id) return { ok: false, error: "ID order tidak valid." };
  if (!bank_id) return { ok: false, error: "Pilih bank tujuan refund." };
  if (!bank_account_name) {
    return { ok: false, error: "Nama pemilik rekening refund wajib diisi." };
  }
  if (!bank_account_number) {
    return { ok: false, error: "Nomor rekening refund wajib diisi." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Nominal refund harus lebih dari Rp 0." };
  }
  if (!url_image || !isSafeHttpUrl(url_image)) {
    return { ok: false, error: "Bukti transfer refund wajib diunggah / URL valid." };
  }

  return {
    ok: true,
    payload: {
      order_id,
      bank_id,
      bank_account_name,
      bank_account_number,
      amount,
      url_image,
      ...(note ? { note } : {}),
    },
  };
}

export function validatePartialPaymentInput(input: {
  paymentId: string;
  orderId: string;
  orderPaymentTypeId: string;
  bankAccountId: string;
  originalAmount: number;
  receivedAmount: number;
}):
  | {
      ok: true;
      receivedAmount: number;
      remainingAmount: number;
    }
  | { ok: false; error: string } {
  const original = Math.trunc(Number(input.originalAmount));
  const received = Math.trunc(Number(input.receivedAmount));

  if (!input.paymentId.trim()) {
    return { ok: false, error: "ID pembayaran awal tidak valid." };
  }
  if (!input.orderId.trim()) {
    return { ok: false, error: "ID order tidak valid." };
  }
  if (!input.orderPaymentTypeId.trim()) {
    return { ok: false, error: "Pilih tipe pembayaran terlebih dahulu." };
  }
  if (!input.bankAccountId.trim()) {
    return { ok: false, error: "Pilih rekening tujuan terlebih dahulu." };
  }
  if (!Number.isFinite(original) || original <= 0) {
    return { ok: false, error: "Nominal tagihan awal tidak valid." };
  }
  if (!Number.isFinite(received) || received <= 0) {
    return { ok: false, error: "Nominal dana diterima harus lebih dari Rp 0." };
  }
  if (received >= original) {
    return {
      ok: false,
      error:
        "Nominal parsial harus lebih kecil dari nominal tagihan awal. Jika penuh, langsung klik Setujui.",
    };
  }

  return {
    ok: true,
    receivedAmount: received,
    remainingAmount: original - received,
  };
}

export function buildPaymentWhatsAppMessage(input: {
  orderCode: string;
  customerName?: string | null;
  payment: OrderPaymentItem;
  trackUrl?: string;
}): string {
  const name = input.customerName?.trim() || "Kak";
  const label = input.payment.payment_type_label || "Pembayaran Order";
  const amountText = formatIDR(input.payment.amount);
  const badge = resolvePaymentApprovalBadge(input.payment.approval_status);
  const trackLine = input.trackUrl
    ? `\n\nPantau & unggah bukti pembayaran di:\n${input.trackUrl}`
    : "";

  if (badge.normalized === "waiting_payment") {
    const bankLabel = [
      input.payment.bank_code || input.payment.bank_name,
      input.payment.account_number,
    ]
      .filter(Boolean)
      .join(" ");
    const acctName = input.payment.account_name
      ? ` a.n. ${input.payment.account_name}`
      : "";
    const bankLine = bankLabel
      ? `\nTransfer ke: *${bankLabel}*${acctName}`
      : "";

    return (
      `Halo ${name},\n\n` +
      `Berikut tagihan *${label}* untuk pesanan *${input.orderCode}*:\n` +
      `Nominal: *${amountText}*` +
      `${bankLine}` +
      `${trackLine}`
    );
  }

  if (badge.normalized === "waiting_approval") {
    return (
      `Halo ${name},\n\n` +
      `Bukti pembayaran *${label}* sebesar *${amountText}* untuk pesanan *${input.orderCode}* sudah kami terima dan sedang dalam proses verifikasi admin.` +
      `${input.trackUrl ? `\n\nCek status pesanan: ${input.trackUrl}` : ""}`
    );
  }

  if (badge.normalized === "approve") {
    return (
      `Halo ${name},\n\n` +
      `Pembayaran *${label}* sebesar *${amountText}* untuk pesanan *${input.orderCode}* telah *DISETUJUI / LUNAS*. Terima kasih!` +
      `${input.trackUrl ? `\n\nCek detail pesanan: ${input.trackUrl}` : ""}`
    );
  }

  if (badge.normalized === "reject") {
    const reason = input.payment.approval_note
      ? `\nAlasan: ${input.payment.approval_note}`
      : "";
    return (
      `Halo ${name},\n\n` +
      `Mohon maaf, bukti pembayaran *${label}* sebesar *${amountText}* untuk pesanan *${input.orderCode}* belum dapat kami setujui (*Ditolak*).` +
      `${reason}\nSilakan hubungi admin atau cek tagihan pengganti di link pelacakan.` +
      `${input.trackUrl ? `\n\n${input.trackUrl}` : ""}`
    );
  }

  const cancelNote = input.payment.approval_note
    ? `\nCatatan: ${input.payment.approval_note}`
    : "";
  return (
    `Halo ${name},\n\n` +
    `Tagihan *${label}* sebesar *${amountText}* untuk pesanan *${input.orderCode}* telah *dibatalkan*.` +
    `${cancelNote}` +
    `${input.trackUrl ? `\n\nCek status pesanan: ${input.trackUrl}` : ""}`
  );
}

export function buildRefundWhatsAppMessage(input: {
  orderCode: string;
  customerName?: string | null;
  reversal: OrderPaymentReversalItem;
  trackUrl?: string;
}): string {
  const name = input.customerName?.trim() || "Kak";
  const amountText = formatIDR(input.reversal.amount);
  const bankTarget = [
    input.reversal.bank_code || input.reversal.bank_name || "Bank",
    input.reversal.bank_account_number,
  ]
    .filter(Boolean)
    .join(" ");
  const noteLine = input.reversal.note ? `\nCatatan: ${input.reversal.note}` : "";
  const trackLine = input.trackUrl
    ? `\n\nCek riwayat refund di:\n${input.trackUrl}`
    : "";

  return (
    `Halo ${name},\n\n` +
    `Pengembalian dana (refund) untuk pesanan *${input.orderCode}* sebesar *${amountText}* telah diproses ke rekening:\n` +
    `*${bankTarget}* (a.n. ${input.reversal.bank_account_name})` +
    `${noteLine}` +
    `${trackLine}`
  );
}

export function suggestNextOrderStatus(
  statuses: Array<{ code: string; name: string; sort_order?: number }>,
  currentStatusCode?: string | null
): { code: string; name: string } | null {
  if (!Array.isArray(statuses) || statuses.length === 0) return null;

  const sorted = [...statuses].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  const currentNorm = (currentStatusCode || "").trim().toLowerCase();
  const candidates = sorted.filter(
    (s) => s.code.trim().toLowerCase() !== currentNorm
  );
  if (candidates.length === 0) return null;

  const currentIdx = sorted.findIndex(
    (s) => s.code.trim().toLowerCase() === currentNorm
  );
  if (currentIdx >= 0 && currentIdx + 1 < sorted.length) {
    const nextInSequence = sorted[currentIdx + 1];
    return { code: nextInSequence.code, name: nextInSequence.name };
  }

  const keywordMatch = candidates.find((s) =>
    /(lunas|paid|dibayar|process|diproses|confirm)/i.test(
      `${s.code} ${s.name}`
    )
  );
  const picked = keywordMatch || candidates[0];
  return { code: picked.code, name: picked.name };
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Cegah formula injection saat file dibuka di Excel/Google Sheets
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildOrderPaymentsCsv(
  payments: OrderPaymentItem[],
  options?: { batchTitle?: string }
): string {
  const headers = [
    "ID Pembayaran",
    "Batch PO",
    "Kode Order",
    "ID Order",
    "Tipe Pembayaran",
    "Bank",
    "Nomor Rekening",
    "Atas Nama",
    "Nominal (IDR)",
    "Status",
    "Catatan",
    "Tanggal Dibuat",
  ];

  const rows = payments.map((p) => {
    const badge = resolvePaymentApprovalBadge(p.approval_status);
    return [
      p.id,
      options?.batchTitle || "",
      p.order_code || "",
      p.order_id,
      p.payment_type_label || "",
      p.bank_code || p.bank_name || "",
      p.account_number || "",
      p.account_name || "",
      Math.trunc(Number(p.amount) || 0),
      badge.label,
      p.approval_note || "",
      p.created_at || "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(","), ...rows].join("\r\n")}`;
}
