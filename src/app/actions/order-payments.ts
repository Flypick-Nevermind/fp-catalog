"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { isSafeHttpUrl } from "@/lib/order-utils";
import {
  ALL_ORDER_PAYMENT_APPROVAL_STATES,
  type BankAccountItem,
  type BankItem,
  extractArrayPayload,
  MAX_PAYMENT_PROOF_BYTES,
  mergeAndSortOrderPayments,
  normalizeBank,
  normalizeBankAccount,
  normalizeOrderPayment,
  normalizeOrderPaymentReversal,
  normalizeOrderPaymentType,
  type OrderPaymentItem,
  type OrderPaymentReversalItem,
  type OrderPaymentTypeItem,
  resolvePaymentApprovalBadge,
  validateBankAccountInput,
  validateBankInput,
  validateOrderPaymentCreateInput,
  validateOrderPaymentReversalInput,
  validateOrderPaymentTypeInput,
  validatePartialPaymentInput,
} from "@/lib/payment-utils";

export interface PaymentActionResult<T = unknown> {
  success: boolean;
  data?: T;
  status?: number;
  error?: string;
}

async function callAdminPaymentApi<T>(
  path: string,
  options?: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    body?: Record<string, unknown>;
    fallbackError: string;
    revalidatePaths?: string[];
  }
): Promise<PaymentActionResult<T>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      status: 401,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const method = options?.method ?? "GET";
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        ...(options?.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<T>(res);
    if (!parsed.ok) {
      let friendlyError = parsed.errorMessage || options?.fallbackError;
      if (res.status === 403) {
        const isGenericHttpError =
          !parsed.errorMessage ||
          parsed.errorMessage === "Permintaan ke server gagal (HTTP 403).";
        friendlyError = isGenericHttpError
          ? "Akses ditolak. Fitur ini khusus untuk role superadmin."
          : parsed.errorMessage || undefined;
      }
      return {
        success: false,
        status: res.status,
        error: friendlyError,
      };
    }

    if (options?.revalidatePaths) {
      for (const p of options.revalidatePaths) {
        revalidatePath(p);
      }
    }

    return {
      success: true,
      status: res.status,
      data: parsed.data ?? undefined,
    };
  } catch {
    return {
      success: false,
      status: 502,
      error: "Gagal terhubung ke server pembayaran.",
    };
  }
}

/* ===========================
 * BANKS
 * =========================== */

export async function listBanksAction(): Promise<
  PaymentActionResult<BankItem[]>
> {
  const res = await callAdminPaymentApi<unknown>("/admin/banks", {
    fallbackError: "Gagal memuat daftar bank.",
  });
  if (!res.success) return { ...res, data: [] };
  const items = extractArrayPayload(res.data).map(normalizeBank);
  return { success: true, data: items };
}

export async function createBankAction(input: {
  bank_name: string;
  bank_code: string;
  bank_desc?: string;
}): Promise<PaymentActionResult<BankItem>> {
  const validated = validateBankInput(input);
  if (!validated.ok) return { success: false, status: 400, error: validated.error };

  const res = await callAdminPaymentApi<unknown>("/admin/banks", {
    method: "POST",
    body: validated.payload,
    fallbackError: "Gagal menambahkan bank.",
    revalidatePaths: ["/admin/banks"],
  });
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeBank(res.data) };
}

export async function updateBankAction(
  id: string,
  input: {
    bank_name?: string;
    bank_code?: string;
    bank_desc?: string | null;
  }
): Promise<PaymentActionResult<BankItem>> {
  if (!id) return { success: false, status: 400, error: "ID bank tidak valid." };
  const payload: Record<string, unknown> = {};
  if (input.bank_name !== undefined) payload.bank_name = input.bank_name.trim();
  if (input.bank_code !== undefined)
    payload.bank_code = input.bank_code.trim().toUpperCase();
  if (input.bank_desc !== undefined)
    payload.bank_desc = input.bank_desc?.trim() ?? "";

  const res = await callAdminPaymentApi<unknown>(
    `/admin/banks/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: payload,
      fallbackError: "Gagal memperbarui bank.",
      revalidatePaths: ["/admin/banks"],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeBank(res.data) };
}

export async function deleteBankAction(
  id: string
): Promise<PaymentActionResult<unknown>> {
  if (!id) return { success: false, status: 400, error: "ID bank tidak valid." };
  return callAdminPaymentApi(`/admin/banks/${encodeURIComponent(id)}`, {
    method: "DELETE",
    fallbackError: "Gagal menghapus bank.",
    revalidatePaths: ["/admin/banks"],
  });
}

/* ===========================
 * BANK ACCOUNTS
 * =========================== */

export async function listBankAccountsAction(): Promise<
  PaymentActionResult<BankAccountItem[]>
> {
  const res = await callAdminPaymentApi<unknown>("/admin/bank-accounts", {
    fallbackError: "Gagal memuat daftar rekening bank.",
  });
  if (!res.success) return { ...res, data: [] };
  const items = extractArrayPayload(res.data).map(normalizeBankAccount);
  return { success: true, data: items };
}

export async function getActiveBankAccountAction(): Promise<
  PaymentActionResult<BankAccountItem | null>
> {
  const res = await callAdminPaymentApi<unknown>("/admin/bank-accounts/active", {
    fallbackError: "Gagal memuat rekening bank aktif.",
  });
  if (!res.success) return { ...res, data: null };
  return {
    success: true,
    data: res.data ? normalizeBankAccount(res.data) : null,
  };
}

export async function createBankAccountAction(input: {
  bank_id: string;
  account_name: string;
  account_number: string;
  is_active?: boolean;
}): Promise<PaymentActionResult<BankAccountItem>> {
  const validated = validateBankAccountInput(input);
  if (!validated.ok) return { success: false, status: 400, error: validated.error };

  const res = await callAdminPaymentApi<unknown>("/admin/bank-accounts", {
    method: "POST",
    body: validated.payload,
    fallbackError: "Gagal menambahkan rekening bank.",
    revalidatePaths: ["/admin/banks"],
  });
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeBankAccount(res.data) };
}

export async function updateBankAccountAction(
  id: string,
  input: {
    bank_id?: string;
    account_name?: string;
    account_number?: string;
    is_active?: boolean;
  }
): Promise<PaymentActionResult<BankAccountItem>> {
  if (!id) {
    return { success: false, status: 400, error: "ID rekening tidak valid." };
  }
  const payload: Record<string, unknown> = {};
  if (input.bank_id !== undefined) payload.bank_id = input.bank_id.trim();
  if (input.account_name !== undefined)
    payload.account_name = input.account_name.trim();
  if (input.account_number !== undefined)
    payload.account_number = input.account_number.trim();
  if (input.is_active !== undefined) payload.is_active = Boolean(input.is_active);

  const res = await callAdminPaymentApi<unknown>(
    `/admin/bank-accounts/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: payload,
      fallbackError: "Gagal memperbarui rekening bank.",
      revalidatePaths: ["/admin/banks"],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeBankAccount(res.data) };
}

export async function deleteBankAccountAction(
  id: string
): Promise<PaymentActionResult<unknown>> {
  if (!id) {
    return { success: false, status: 400, error: "ID rekening tidak valid." };
  }
  return callAdminPaymentApi(`/admin/bank-accounts/${encodeURIComponent(id)}`, {
    method: "DELETE",
    fallbackError:
      "Gagal menghapus rekening bank. Nonaktifkan rekening terlebih dahulu bila sedang aktif.",
    revalidatePaths: ["/admin/banks"],
  });
}

/* ===========================
 * ORDER PAYMENT TYPES
 * =========================== */

export async function listOrderPaymentTypesAction(): Promise<
  PaymentActionResult<OrderPaymentTypeItem[]>
> {
  const res = await callAdminPaymentApi<unknown>(
    "/admin/order-payment-types",
    {
      fallbackError: "Gagal memuat daftar tipe pembayaran.",
    }
  );
  if (!res.success) return { ...res, data: [] };
  const items = extractArrayPayload(res.data)
    .map(normalizeOrderPaymentType)
    .filter((t) => !t.is_delete);
  return { success: true, data: items };
}

export async function createOrderPaymentTypeAction(input: {
  payment_type: string;
  payment_type_desc?: string;
}): Promise<PaymentActionResult<OrderPaymentTypeItem>> {
  const validated = validateOrderPaymentTypeInput(input);
  if (!validated.ok) return { success: false, status: 400, error: validated.error };

  const res = await callAdminPaymentApi<unknown>("/admin/order-payment-types", {
    method: "POST",
    body: validated.payload,
    fallbackError: "Gagal membuat tipe pembayaran.",
    revalidatePaths: ["/admin/order-payments"],
  });
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPaymentType(res.data) };
}

export async function updateOrderPaymentTypeAction(
  id: string,
  input: {
    payment_type?: string;
    payment_type_desc?: string | null;
  }
): Promise<PaymentActionResult<OrderPaymentTypeItem>> {
  if (!id) {
    return {
      success: false,
      status: 400,
      error: "ID tipe pembayaran tidak valid.",
    };
  }
  const payload: Record<string, unknown> = {};
  if (input.payment_type !== undefined)
    payload.payment_type = input.payment_type.trim();
  if (input.payment_type_desc !== undefined)
    payload.payment_type_desc = input.payment_type_desc?.trim() ?? "";

  const res = await callAdminPaymentApi<unknown>(
    `/admin/order-payment-types/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: payload,
      fallbackError: "Gagal memperbarui tipe pembayaran.",
      revalidatePaths: ["/admin/order-payments"],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPaymentType(res.data) };
}

export async function deleteOrderPaymentTypeAction(
  id: string
): Promise<PaymentActionResult<unknown>> {
  if (!id) {
    return {
      success: false,
      status: 400,
      error: "ID tipe pembayaran tidak valid.",
    };
  }
  return callAdminPaymentApi(
    `/admin/order-payment-types/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus tipe pembayaran.",
      revalidatePaths: ["/admin/order-payments"],
    }
  );
}

export async function uploadOrderPaymentProofAction(
  paymentId: string,
  formData: FormData,
  orderId?: string
): Promise<PaymentActionResult<OrderPaymentItem>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      status: 401,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (!paymentId) {
    return { success: false, status: 400, error: "ID pembayaran tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/order-payments/${encodeURIComponent(paymentId)}/image`,
      {
        method: "POST",
        body: formData,
        cache: "no-store",
      }
    );
    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        status: res.status,
        error: parsed.errorMessage || "Gagal mengunggah bukti pembayaran.",
      };
    }

    revalidatePath("/admin/order-payments");
    if (orderId) {
      revalidatePath(`/admin/orders/${orderId}`);
    }

    return {
      success: true,
      status: res.status,
      data: normalizeOrderPayment(parsed.data),
    };
  } catch {
    return {
      success: false,
      status: 502,
      error: "Gagal terhubung ke server upload bukti pembayaran.",
    };
  }
}

/* ===========================
 * ORDER PAYMENTS
 * =========================== */

async function fetchOrderPaymentsSingle(params?: {
  order_id?: string;
  approval?: string;
}): Promise<PaymentActionResult<OrderPaymentItem[]>> {
  const qs = new URLSearchParams();
  if (params?.order_id?.trim()) qs.set("order_id", params.order_id.trim());
  if (params?.approval?.trim()) qs.set("approval", params.approval.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  const res = await callAdminPaymentApi<unknown>(
    `/admin/order-payments${suffix}`,
    {
      fallbackError: "Gagal memuat daftar pembayaran order.",
    }
  );
  if (!res.success) return { ...res, data: [] };
  const items = extractArrayPayload(res.data).map(normalizeOrderPayment);
  return { success: true, data: items };
}

export async function listAdminOrderPaymentsAction(params?: {
  order_id?: string;
  approval?: string;
}): Promise<PaymentActionResult<OrderPaymentItem[]>> {
  const hasOrderId = Boolean(params?.order_id?.trim());
  const hasApproval = Boolean(params?.approval?.trim());

  // Backend GET /admin/order-payments tanpa parameter hanya mengembalikan state default (waiting_approval),
  // sehingga mode "Semua Status" menggabungkan seluruh state agar antrian menampilkan semua tagihan.
  if (hasOrderId || hasApproval) {
    return fetchOrderPaymentsSingle(params);
  }

  const results = await Promise.all(
    ALL_ORDER_PAYMENT_APPROVAL_STATES.map((approval) =>
      fetchOrderPaymentsSingle({ approval })
    )
  );
  const succeeded = results.filter((r) => r.success);
  if (succeeded.length === 0) {
    const firstErr = results[0];
    return {
      success: false,
      status: firstErr?.status ?? 502,
      error: firstErr?.error || "Gagal memuat daftar pembayaran order.",
      data: [],
    };
  }

  return {
    success: true,
    data: mergeAndSortOrderPayments(succeeded.map((r) => r.data || [])),
  };
}

export async function createAdminOrderPaymentAction(input: {
  order_id: string;
  order_payment_type_id: string;
  bank_account_id: string;
  order_payment_amount: number;
  order_payment_image?: string;
  order_payment_approval_note?: string;
}): Promise<PaymentActionResult<OrderPaymentItem>> {
  const validated = validateOrderPaymentCreateInput(input);
  if (!validated.ok) return { success: false, status: 400, error: validated.error };

  const res = await callAdminPaymentApi<unknown>("/admin/order-payments", {
    method: "POST",
    body: validated.payload,
    fallbackError: "Gagal membuat tagihan pembayaran.",
    revalidatePaths: [
      "/admin/order-payments",
      `/admin/orders/${validated.payload.order_id}`,
    ],
  });
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPayment(res.data) };
}

export async function approveOrRejectOrderPaymentAction(
  paymentId: string,
  input: {
    approval: "approve" | "reject" | "cancel";
    note?: string;
    orderId?: string;
  }
): Promise<PaymentActionResult<OrderPaymentItem>> {
  if (!paymentId) {
    return { success: false, status: 400, error: "ID pembayaran tidak valid." };
  }
  const cleanNote = input.note?.trim();
  const res = await callAdminPaymentApi<unknown>(
    `/admin/order-payments/${encodeURIComponent(paymentId)}/approval`,
    {
      method: "POST",
      body: {
        approval: input.approval,
        ...(cleanNote ? { note: cleanNote } : {}),
      },
      fallbackError: "Gagal memproses status pembayaran.",
      revalidatePaths: [
        "/admin/order-payments",
        ...(input.orderId ? [`/admin/orders/${input.orderId}`] : []),
      ],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPayment(res.data) };
}

export async function cancelOrderPaymentAction(
  paymentId: string,
  input?: { note?: string; orderId?: string }
): Promise<PaymentActionResult<OrderPaymentItem>> {
  if (!paymentId) {
    return { success: false, status: 400, error: "ID pembayaran tidak valid." };
  }
  const cleanNote = input?.note?.trim();
  const res = await callAdminPaymentApi<unknown>(
    `/admin/order-payments/${encodeURIComponent(paymentId)}/cancel`,
    {
      method: "POST",
      body: cleanNote ? { note: cleanNote } : {},
      fallbackError: "Gagal membatalkan tagihan pembayaran.",
      revalidatePaths: [
        "/admin/order-payments",
        ...(input?.orderId ? [`/admin/orders/${input.orderId}`] : []),
      ],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPayment(res.data) };
}

/* ===========================
 * ORDER PAYMENT REVERSALS
 * =========================== */

export async function listAdminOrderPaymentReversalsAction(
  orderId: string
): Promise<PaymentActionResult<OrderPaymentReversalItem[]>> {
  const qs = orderId.trim()
    ? `?order_id=${encodeURIComponent(orderId.trim())}`
    : "";
  const res = await callAdminPaymentApi<unknown>(
    `/admin/order-payment-reversals${qs}`,
    {
      fallbackError: "Gagal memuat riwayat refund pembayaran.",
    }
  );
  if (!res.success) return { ...res, data: [] };
  const items = extractArrayPayload(res.data).map(normalizeOrderPaymentReversal);
  return { success: true, data: items };
}

export async function createAdminOrderPaymentReversalAction(input: {
  order_id: string;
  bank_id: string;
  bank_account_name: string;
  bank_account_number: string;
  amount: number;
  url_image: string;
  note?: string;
}): Promise<PaymentActionResult<OrderPaymentReversalItem>> {
  const validated = validateOrderPaymentReversalInput(input);
  if (!validated.ok) return { success: false, status: 400, error: validated.error };

  const res = await callAdminPaymentApi<unknown>(
    "/admin/order-payment-reversals",
    {
      method: "POST",
      body: validated.payload,
      fallbackError: "Gagal mencatat refund pembayaran.",
      revalidatePaths: [
        "/admin/order-payments",
        `/admin/orders/${validated.payload.order_id}`,
      ],
    }
  );
  if (!res.success) return { success: false, status: res.status, error: res.error };
  return { success: true, data: normalizeOrderPaymentReversal(res.data) };
}

async function buildProofFormDataFromUrl(
  imageUrl: string
): Promise<FormData | null> {
  if (!isSafeHttpUrl(imageUrl)) return null;
  try {
    const targetUrl = new URL(imageUrl);
    const apiUrl = new URL(getApiBaseUrl());
    const hostname = targetUrl.hostname.toLowerCase();
    const isPrivateOrLocal =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.startsWith("169.254.") ||
      hostname.startsWith("10.") ||
      hostname.startsWith("192.168.");
    if (isPrivateOrLocal && targetUrl.origin !== apiUrl.origin) {
      return null;
    }

    const res = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;

    const contentType = (
      res.headers.get("content-type") || "image/jpeg"
    ).toLowerCase();
    if (!contentType.startsWith("image/")) return null;

    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_PAYMENT_PROOF_BYTES) {
      return null;
    }

    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : "jpg";
    const blob = new Blob([buf], { type: contentType });
    const fd = new FormData();
    fd.append("file", blob, `partial-proof.${ext}`);
    return fd;
  } catch {
    return null;
  }
}

export async function processPartialOrderPaymentAction(input: {
  paymentId: string;
  orderId: string;
  orderPaymentTypeId: string;
  bankAccountId: string;
  originalAmount: number;
  receivedAmount: number;
  imageUrl?: string | null;
  rejectNote?: string;
  createRemainingBill?: boolean;
}): Promise<
  PaymentActionResult<{
    paidPayment: OrderPaymentItem;
    remainingPayment?: OrderPaymentItem;
    autoApproved: boolean;
  }>
> {
  const validated = validatePartialPaymentInput({
    paymentId: input.paymentId,
    orderId: input.orderId,
    orderPaymentTypeId: input.orderPaymentTypeId,
    bankAccountId: input.bankAccountId,
    originalAmount: input.originalAmount,
    receivedAmount: input.receivedAmount,
  });
  if (!validated.ok) {
    return { success: false, status: 400, error: validated.error };
  }

  const { receivedAmount, remainingAmount } = validated;
  const note =
    input.rejectNote?.trim() ||
    `Pembayaran parsial diterima Rp ${receivedAmount.toLocaleString("id-ID")}, sisa Rp ${remainingAmount.toLocaleString("id-ID")}`;

  // 1. Tolak tagihan awal dulu agar historical awal terjaga & mencegah duplikasi bila sudah final
  const rejectRes = await approveOrRejectOrderPaymentAction(input.paymentId, {
    approval: "reject",
    note,
    orderId: input.orderId,
  });
  if (!rejectRes.success) {
    return {
      success: false,
      status: rejectRes.status,
      error: rejectRes.error || "Gagal menandai tagihan awal sebagai ditolak.",
    };
  }

  // 2. Buat tagihan baru sebesar dana riil yang diterima
  const cleanImage = input.imageUrl?.trim() || "";
  const createPaidRes = await createAdminOrderPaymentAction({
    order_id: input.orderId,
    order_payment_type_id: input.orderPaymentTypeId,
    bank_account_id: input.bankAccountId,
    order_payment_amount: receivedAmount,
    ...(cleanImage ? { order_payment_image: cleanImage } : {}),
    order_payment_approval_note: `Pembayaran parsial dari tagihan sebelumnya (Rp ${receivedAmount.toLocaleString("id-ID")})`,
  });
  if (!createPaidRes.success || !createPaidRes.data) {
    return {
      success: false,
      status: createPaidRes.status,
      error:
        createPaidRes.error ||
        "Tagihan awal ditolak, namun gagal membuat tagihan parsial baru.",
    };
  }

  let paidPayment = createPaidRes.data;
  let autoApproved =
    resolvePaymentApprovalBadge(paidPayment.approval_status).normalized ===
    "approve";

  // Jika state awal masih waiting_payment dan ada bukti gambar, unggah bukti agar bisa langsung disetujui
  if (
    !autoApproved &&
    resolvePaymentApprovalBadge(paidPayment.approval_status).normalized ===
      "waiting_payment" &&
    cleanImage
  ) {
    const proofFd = await buildProofFormDataFromUrl(cleanImage);
    if (proofFd) {
      const uploadRes = await uploadOrderPaymentProofAction(
        paidPayment.id,
        proofFd,
        input.orderId
      );
      if (uploadRes.success && uploadRes.data) {
        paidPayment = uploadRes.data;
      }
    }
  }

  if (
    !autoApproved &&
    resolvePaymentApprovalBadge(paidPayment.approval_status).normalized ===
      "waiting_approval"
  ) {
    const approveRes = await approveOrRejectOrderPaymentAction(paidPayment.id, {
      approval: "approve",
      note: "Disetujui otomatis lewat helper pembayaran parsial",
      orderId: input.orderId,
    });
    if (approveRes.success && approveRes.data) {
      paidPayment = approveRes.data;
      autoApproved = true;
    }
  }

  // 3. Buat tagihan sisa jika dipilih
  let remainingPayment: OrderPaymentItem | undefined;
  if (input.createRemainingBill !== false && remainingAmount > 0) {
    const createRemRes = await createAdminOrderPaymentAction({
      order_id: input.orderId,
      order_payment_type_id: input.orderPaymentTypeId,
      bank_account_id: input.bankAccountId,
      order_payment_amount: remainingAmount,
      order_payment_approval_note: `Sisa kekurangan dari tagihan sebelumnya (Rp ${remainingAmount.toLocaleString("id-ID")})`,
    });
    if (createRemRes.success && createRemRes.data) {
      remainingPayment = createRemRes.data;
    }
  }

  revalidatePath("/admin/order-payments");
  revalidatePath(`/admin/orders/${input.orderId}`);

  return {
    success: true,
    data: {
      paidPayment,
      remainingPayment,
      autoApproved,
    },
  };
}
