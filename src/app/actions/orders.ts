"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";

export interface OrderItemOut {
  id: string;
  order_id?: string;
  name: string;
  link?: string | null;
  line_notes?: string | null;
  qty: number;
  unit_price: number;
  subtotal?: number;
  line_type?: "item" | "reversal" | string;
  reverses_item_id?: string | null;
  created_at?: string;
}

export interface OrderExternalOut {
  id: string;
  order_id?: string;
  deskripsi: string;
  price: number;
  line_type?: "cost" | "reversal" | string;
  reverses_line_id?: string | null;
  created_at?: string;
}

export interface OrderStatusEventOut {
  id: string | number;
  order_id?: string;
  status_id?: string;
  status_code?: string;
  status?: string;
  status_name_snapshot?: string;
  status_name?: string;
  note?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  at?: string;
  created_at?: string;
}

export interface OrderOut {
  id: string;
  code: string;
  batch_id?: string | null;
  batch_title?: string | null;
  customer_name: string;
  customer_phone: string;
  pic_id?: string | null;
  pic_name?: string | null;
  pic_email?: string | null;
  current_status_id?: string | null;
  current_status_code?: string | null;
  current_status_name?: string | null;
  current_status?: string | null;
  status?: string | null;
  status_code?: string | null;
  status_name?: string | null;
  notes?: string | null;
  total_amount: number;
  items_count?: number;
  is_voided: boolean;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at?: string;
  items?: OrderItemOut[];
  external_costs?: OrderExternalOut[];
  status_events?: OrderStatusEventOut[];
}

export interface OrderListResponse {
  items: OrderOut[];
  total: number;
  page: number;
  per_page: number;
}

export interface CreateOrderInput {
  batch_id?: string;
  customer_name: string;
  customer_phone: string;
  pic_id?: string;
  initial_status?: string;
  notes?: string;
  items: {
    name: string;
    link?: string;
    line_notes?: string;
    qty: number;
    unit_price: number;
  }[];
  external_costs?: {
    deskripsi: string;
    price: number;
  }[];
}

export interface OrderActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listOrdersAction(params?: {
  status?: string;
  pic_id?: string;
  voided?: string;
  q?: string;
  page?: number;
  per_page?: number;
}): Promise<OrderActionResult<OrderListResponse>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const search = new URLSearchParams();
  if (params?.status) search.set("status", params.status);
  if (params?.pic_id) search.set("pic_id", params.pic_id);
  if (params?.voided) search.set("voided", params.voided);
  if (params?.q?.trim()) search.set("q", params.q.trim());
  search.set("page", String(params?.page ?? 1));
  search.set("per_page", String(params?.per_page ?? 20));

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders?${search.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderListResponse>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar order.",
      };
    }

    const totalRaw = Number(parsed.data.total ?? 0);
    const pageRaw = Number(parsed.data.page ?? params?.page ?? 1);
    const perPageRaw = Number(parsed.data.per_page ?? params?.per_page ?? 20);

    return {
      success: true,
      data: {
        items: Array.isArray(parsed.data.items) ? parsed.data.items : [],
        total: Number.isFinite(totalRaw) && totalRaw >= 0 ? totalRaw : 0,
        page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.trunc(pageRaw) : 1,
        per_page:
          Number.isFinite(perPageRaw) && perPageRaw >= 1
            ? Math.trunc(perPageRaw)
            : 20,
      },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function getOrderDetailAction(
  id: string
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!id) {
    return { success: false, error: "ID order tidak valid." };
  }

  try {
    const base = getApiBaseUrl();
    const headers = { Authorization: `Bearer ${session.accessToken}` };

    const res = await fetch(`${base}/admin/orders/${encodeURIComponent(id)}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Order tidak ditemukan.",
      };
    }

    const order = parsed.data;

    // Jika endpoint detail belum menyertakan items / external / status_events, fetch paralel
    const [itemsRes, extRes, eventsRes] = await Promise.all([
      Array.isArray(order.items)
        ? Promise.resolve(null)
        : fetch(`${base}/admin/orders/${encodeURIComponent(id)}/items`, {
            method: "GET",
            headers,
            cache: "no-store",
          }).catch(() => null),
      Array.isArray(order.external_costs)
        ? Promise.resolve(null)
        : fetch(`${base}/admin/orders/${encodeURIComponent(id)}/external`, {
            method: "GET",
            headers,
            cache: "no-store",
          }).catch(() => null),
      Array.isArray(order.status_events)
        ? Promise.resolve(null)
        : fetch(`${base}/admin/orders/${encodeURIComponent(id)}/status-events`, {
            method: "GET",
            headers,
            cache: "no-store",
          }).catch(() => null),
    ]);

    if (itemsRes) {
      const p = await parseApiResponse<OrderItemOut[]>(itemsRes);
      if (p.ok && Array.isArray(p.data)) order.items = p.data;
    }
    if (extRes) {
      const p = await parseApiResponse<OrderExternalOut[]>(extRes);
      if (p.ok && Array.isArray(p.data)) order.external_costs = p.data;
    }
    if (eventsRes) {
      const p = await parseApiResponse<OrderStatusEventOut[]>(eventsRes);
      if (p.ok && Array.isArray(p.data)) order.status_events = p.data;
    }

    return { success: true, data: order };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createOrderAction(
  input: CreateOrderInput
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const customerName = input.customer_name.trim();
  const customerPhone = input.customer_phone.trim();

  if (!customerName || !customerPhone) {
    return {
      success: false,
      error: "Nama dan nomor telepon customer wajib diisi.",
    };
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return {
      success: false,
      error: "Minimal harus ada 1 item pada order.",
    };
  }

  const cleanItems = [];
  for (const item of input.items) {
    const name = item.name.trim();
    const qty = Math.trunc(Number(item.qty));
    const unitPrice = Math.trunc(Number(item.unit_price));
    const link = item.link?.trim() || "";
    const lineNotes = item.line_notes?.trim() || "";

    if (!name) {
      return { success: false, error: "Nama setiap item wajib diisi." };
    }
    if (!Number.isFinite(qty) || qty < 1) {
      return { success: false, error: `Qty item "${name}" minimal 1.` };
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return {
        success: false,
        error: `Harga satuan item "${name}" tidak boleh negatif.`,
      };
    }
    if (link) {
      try {
        const u = new URL(link);
        if (u.protocol !== "http:" && u.protocol !== "https:") {
          return {
            success: false,
            error: `Link item "${name}" harus diawali http:// atau https://.`,
          };
        }
      } catch {
        return {
          success: false,
          error: `Link item "${name}" bukan URL yang valid.`,
        };
      }
    }

    cleanItems.push({
      name,
      qty,
      unit_price: unitPrice,
      ...(link ? { link } : {}),
      ...(lineNotes ? { line_notes: lineNotes } : {}),
    });
  }

  const cleanExternal = [];
  if (Array.isArray(input.external_costs)) {
    for (const ext of input.external_costs) {
      const deskripsi = ext.deskripsi.trim();
      const price = Math.trunc(Number(ext.price));
      if (!deskripsi) {
        return {
          success: false,
          error: "Deskripsi setiap biaya external wajib diisi.",
        };
      }
      if (!Number.isFinite(price) || price < 0) {
        return {
          success: false,
          error: `Nominal biaya external "${deskripsi}" tidak boleh negatif.`,
        };
      }
      cleanExternal.push({ deskripsi, price });
    }
  }

  const payload: Record<string, unknown> = {
    customer_name: customerName,
    customer_phone: customerPhone,
    items: cleanItems,
  };

  if (cleanExternal.length > 0) {
    payload.external_costs = cleanExternal;
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim();
  }
  if (input.initial_status?.trim()) {
    payload.initial_status = input.initial_status.trim();
  }
  if (input.batch_id?.trim()) {
    payload.batch_id = input.batch_id.trim();
  }
  if (session.user.role === "superadmin" && input.pic_id?.trim()) {
    payload.pic_id = input.pic_id.trim();
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat order baru.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin/po-batches");
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateOrderInfoAction(
  id: string,
  input: {
    customer_name: string;
    customer_phone: string;
    notes?: string;
    batch_id?: string;
  }
): Promise<OrderActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const customerName = input.customer_name.trim();
  const customerPhone = input.customer_phone.trim();
  if (!id || !customerName || !customerPhone) {
    return {
      success: false,
      error: "Nama dan nomor telepon customer wajib diisi.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          notes: input.notes?.trim() ?? "",
          ...(input.batch_id !== undefined
            ? { batch_id: input.batch_id.trim() }
            : {}),
        }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui informasi order.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    revalidatePath("/admin/po-batches");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function addOrderItemAction(
  id: string,
  input: {
    name: string;
    link?: string;
    line_notes?: string;
    qty: number;
    unit_price: number;
  }
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const name = input.name.trim();
  const qty = Math.trunc(Number(input.qty));
  const unitPrice = Math.trunc(Number(input.unit_price));
  const link = input.link?.trim() || "";
  const lineNotes = input.line_notes?.trim() || "";

  if (!id || !name) {
    return { success: false, error: "Nama item wajib diisi." };
  }
  if (!Number.isFinite(qty) || qty < 1) {
    return { success: false, error: "Qty minimal 1." };
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    return { success: false, error: "Harga satuan tidak boleh negatif." };
  }
  if (link) {
    try {
      const u = new URL(link);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return {
          success: false,
          error: "Link item harus diawali http:// atau https://.",
        };
      }
    } catch {
      return { success: false, error: "Format URL link item tidak valid." };
    }
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/items`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          name,
          qty,
          unit_price: unitPrice,
          ...(link ? { link } : {}),
          ...(lineNotes ? { line_notes: lineNotes } : {}),
        }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menambahkan item ke order.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function reverseOrderItemAction(
  id: string,
  input: {
    reverses_item_id: string;
    qty?: number;
  }
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!id || !input.reverses_item_id) {
    return { success: false, error: "ID item yang dikoreksi tidak valid." };
  }

  const body: { reverses_item_id: string; qty?: number } = {
    reverses_item_id: input.reverses_item_id,
  };
  if (input.qty !== undefined) {
    const q = Math.trunc(Number(input.qty));
    if (!Number.isFinite(q) || q <= 0) {
      return { success: false, error: "Jumlah qty reversal minimal 1." };
    }
    body.qty = q;
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/items/reversal`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal melakukan reversal item.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function addOrderExternalAction(
  id: string,
  input: {
    deskripsi: string;
    price: number;
  }
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const deskripsi = input.deskripsi.trim();
  const price = Math.trunc(Number(input.price));
  if (!id || !deskripsi) {
    return { success: false, error: "Deskripsi biaya external wajib diisi." };
  }
  if (!Number.isFinite(price) || price < 0) {
    return { success: false, error: "Nominal biaya tidak boleh negatif." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/external`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ deskripsi, price }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menambahkan biaya external.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function reverseOrderExternalAction(
  id: string,
  input: {
    reverses_line_id: string;
    price?: number;
  }
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!id || !input.reverses_line_id) {
    return { success: false, error: "ID biaya external tidak valid." };
  }

  const body: { reverses_line_id: string; price?: number } = {
    reverses_line_id: input.reverses_line_id,
  };
  if (input.price !== undefined) {
    const p = Math.trunc(Number(input.price));
    if (!Number.isFinite(p) || p <= 0) {
      return { success: false, error: "Nominal reversal harus lebih dari 0." };
    }
    body.price = p;
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/external/reversal`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal melakukan reversal biaya external.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function changeOrderStatusAction(
  id: string,
  input: {
    status: string;
    note?: string;
  }
): Promise<OrderActionResult<OrderOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const status = input.status.trim();
  if (!id || !status) {
    return { success: false, error: "Status baru wajib dipilih." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/status`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          status,
          ...(input.note?.trim() ? { note: input.note.trim() } : {}),
        }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengubah status order.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function voidOrderAction(
  id: string
): Promise<OrderActionResult> {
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
      error: "Hanya superadmin yang dapat melakukan void order.",
    };
  }

  if (!id) {
    return { success: false, error: "ID order tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/orders/${encodeURIComponent(id)}/void`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal melakukan void order.",
      };
    }

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${id}`);
    revalidatePath("/admin/po-batches");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
