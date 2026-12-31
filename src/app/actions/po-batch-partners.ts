"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";

export interface PoBatchPartnerOut {
  id: string;
  po_batch_id: string;
  third_party_id: string;
  title: string;
  notes: string;
  po_batch?: {
    po_batch_id: string;
    title: string;
  } | null;
  third_party?: {
    third_party_id: string;
    name: string;
    phone: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface PoBatchPartnerInput {
  po_batch_id: string;
  third_party_id: string;
  title: string;
  notes?: string;
}

export interface PoBatchPartnerOrderOut {
  id: string;
  po_batch_partner_id: string;
  order_id: string;
  order?: {
    order_id: string;
    code: string;
    customer_name: string;
    total_amount: number;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface PoBatchPartnerOrderInput {
  po_batch_partner_id: string;
  order_id: string;
}

export interface PoBatchPartnerPaymentOut {
  id: string;
  po_batch_partner_id: string;
  amount: number;
  bank_id: string;
  bank_account_number: string;
  bank_account_name: string;
  url_image?: string | null;
  note?: string | null;
  bank?: {
    bank_name: string;
    bank_code: string;
    bank_desc?: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface PoBatchPartnerPaymentInput {
  po_batch_partner_id: string;
  bank_id: string;
  bank_account_number: string;
  bank_account_name: string;
  amount: number;
  note?: string;
  url_image?: string;
}

export interface PoBatchPartnerActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

async function requestPartnerApi<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    fallbackError: string;
  }
): Promise<PoBatchPartnerActionResult<T>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (session.user.role !== "superadmin") {
    return {
      success: false,
      error: "Hanya superadmin yang dapat mengelola partner PO batch.",
    };
  }

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.accessToken}`,
    };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<T>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || options.fallbackError,
      };
    }

    return {
      success: true,
      data: parsed.data ?? undefined,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function listPoBatchPartnersAction(
  poBatchId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerOut[]>> {
  const qs = poBatchId
    ? `?po_batch_id=${encodeURIComponent(poBatchId)}`
    : "";
  const res = await requestPartnerApi<PoBatchPartnerOut[]>(
    `/admin/po-batch-partners${qs}`,
    {
      method: "GET",
      fallbackError: "Gagal memuat daftar partner PO batch.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function createPoBatchPartnerAction(
  input: PoBatchPartnerInput
): Promise<PoBatchPartnerActionResult<PoBatchPartnerOut>> {
  if (!input.po_batch_id || !input.third_party_id || !input.title.trim()) {
    return {
      success: false,
      error: "PO batch, partner, dan judul tugas wajib diisi.",
    };
  }

  const res = await requestPartnerApi<PoBatchPartnerOut>(
    "/admin/po-batch-partners",
    {
      method: "POST",
      body: {
        po_batch_id: input.po_batch_id,
        third_party_id: input.third_party_id,
        title: input.title.trim(),
        notes: (input.notes || "").trim(),
      },
      fallbackError: "Gagal menambahkan partner ke PO batch.",
    }
  );
  if (res.success) {
    revalidatePath(`/admin/po-batches/${input.po_batch_id}`);
  }
  return res;
}

export async function updatePoBatchPartnerAction(
  id: string,
  input: PoBatchPartnerInput
): Promise<PoBatchPartnerActionResult<PoBatchPartnerOut>> {
  if (
    !id ||
    !input.po_batch_id ||
    !input.third_party_id ||
    !input.title.trim()
  ) {
    return {
      success: false,
      error: "ID, PO batch, partner, dan judul tugas wajib diisi.",
    };
  }

  const res = await requestPartnerApi<PoBatchPartnerOut>(
    `/admin/po-batch-partners/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: {
        po_batch_id: input.po_batch_id,
        third_party_id: input.third_party_id,
        title: input.title.trim(),
        notes: (input.notes || "").trim(),
      },
      fallbackError: "Gagal memperbarui partner PO batch.",
    }
  );
  if (res.success) {
    revalidatePath(`/admin/po-batches/${input.po_batch_id}`);
  }
  return res;
}

export async function deletePoBatchPartnerAction(
  id: string,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult> {
  if (!id) {
    return { success: false, error: "ID partner PO batch tidak valid." };
  }

  const res = await requestPartnerApi(
    `/admin/po-batch-partners/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus partner PO batch.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}

export async function listPoBatchPartnerOrdersAction(
  poBatchPartnerId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerOrderOut[]>> {
  const qs = poBatchPartnerId
    ? `?po_batch_partner_id=${encodeURIComponent(poBatchPartnerId)}`
    : "";
  const res = await requestPartnerApi<PoBatchPartnerOrderOut[]>(
    `/admin/po-batch-partner-orders${qs}`,
    {
      method: "GET",
      fallbackError: "Gagal memuat daftar order partner.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function createPoBatchPartnerOrderAction(
  input: PoBatchPartnerOrderInput,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerOrderOut>> {
  if (!input.po_batch_partner_id || !input.order_id) {
    return { success: false, error: "Partner dan order wajib dipilih." };
  }

  const res = await requestPartnerApi<PoBatchPartnerOrderOut>(
    "/admin/po-batch-partner-orders",
    {
      method: "POST",
      body: {
        po_batch_partner_id: input.po_batch_partner_id,
        order_id: input.order_id,
      },
      fallbackError: "Gagal meng-assign order ke partner.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}

export async function deletePoBatchPartnerOrderAction(
  id: string,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult> {
  if (!id) {
    return { success: false, error: "ID order partner tidak valid." };
  }

  const res = await requestPartnerApi(
    `/admin/po-batch-partner-orders/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus assignment order dari partner.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}

export async function listPoBatchPartnerPaymentsAction(
  poBatchPartnerId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerPaymentOut[]>> {
  const qs = poBatchPartnerId
    ? `?po_batch_partner_id=${encodeURIComponent(poBatchPartnerId)}`
    : "";
  const res = await requestPartnerApi<PoBatchPartnerPaymentOut[]>(
    `/admin/po-batch-partner-payments${qs}`,
    {
      method: "GET",
      fallbackError: "Gagal memuat histori pembayaran partner.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function createPoBatchPartnerPaymentAction(
  input: PoBatchPartnerPaymentInput,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerPaymentOut>> {
  if (
    !input.po_batch_partner_id ||
    !input.bank_id ||
    !input.bank_account_number.trim() ||
    !input.bank_account_name.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    return {
      success: false,
      error: "Partner, bank, nomor & nama rekening, serta nominal (> 0) wajib diisi.",
    };
  }

  const res = await requestPartnerApi<PoBatchPartnerPaymentOut>(
    "/admin/po-batch-partner-payments",
    {
      method: "POST",
      body: {
        po_batch_partner_id: input.po_batch_partner_id,
        bank_id: input.bank_id,
        bank_account_number: input.bank_account_number.trim(),
        bank_account_name: input.bank_account_name.trim(),
        amount: Math.trunc(input.amount),
        note: (input.note || "").trim(),
        url_image: (input.url_image || "").trim(),
      },
      fallbackError: "Gagal mencatat pembayaran ke partner.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}

export async function updatePoBatchPartnerPaymentAction(
  id: string,
  input: PoBatchPartnerPaymentInput,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult<PoBatchPartnerPaymentOut>> {
  if (
    !id ||
    !input.po_batch_partner_id ||
    !input.bank_id ||
    !input.bank_account_number.trim() ||
    !input.bank_account_name.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    return {
      success: false,
      error: "Data pembayaran partner tidak lengkap.",
    };
  }

  const res = await requestPartnerApi<PoBatchPartnerPaymentOut>(
    `/admin/po-batch-partner-payments/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: {
        po_batch_partner_id: input.po_batch_partner_id,
        bank_id: input.bank_id,
        bank_account_number: input.bank_account_number.trim(),
        bank_account_name: input.bank_account_name.trim(),
        amount: Math.trunc(input.amount),
        note: (input.note || "").trim(),
        url_image: (input.url_image || "").trim(),
      },
      fallbackError: "Gagal memperbarui pembayaran partner.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}

export async function deletePoBatchPartnerPaymentAction(
  id: string,
  poBatchId?: string
): Promise<PoBatchPartnerActionResult> {
  if (!id) {
    return { success: false, error: "ID pembayaran partner tidak valid." };
  }

  const res = await requestPartnerApi(
    `/admin/po-batch-partner-payments/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus pembayaran partner.",
    }
  );
  if (res.success && poBatchId) {
    revalidatePath(`/admin/po-batches/${poBatchId}`);
  }
  return res;
}
