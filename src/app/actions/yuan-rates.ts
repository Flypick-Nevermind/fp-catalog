"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";

export interface YuanRateItem {
  id: string;
  rate: number;
  note?: string | null;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface YuanRateInput {
  rate: number;
  note?: string;
}

export interface YuanRateActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listAdminYuanRatesAction(): Promise<
  YuanRateActionResult<YuanRateItem[]>
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/yuan-rates`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<YuanRateItem[]>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat riwayat kurs Yuan.",
      };
    }

    return {
      success: true,
      data: Array.isArray(parsed.data) ? parsed.data : [],
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createYuanRateAction(
  input: YuanRateInput
): Promise<YuanRateActionResult<YuanRateItem>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0) {
    return {
      success: false,
      error: "Nilai kurs harus berupa angka lebih dari 0.",
    };
  }

  const trimmedNote = input.note?.trim();
  const payload: YuanRateInput = { rate };
  if (trimmedNote) {
    payload.note = trimmedNote;
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/yuan-rates`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<YuanRateItem>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat kurs Yuan baru.",
      };
    }

    revalidatePath("/admin/yuan-rates");
    revalidatePath("/admin");
    revalidatePath("/admin/products/new");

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

export async function updateYuanRateAction(
  id: string,
  input: YuanRateInput
): Promise<YuanRateActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return {
      success: false,
      error: "ID kurs Yuan tidak valid.",
    };
  }

  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0) {
    return {
      success: false,
      error: "Nilai kurs harus berupa angka lebih dari 0.",
    };
  }

  const payload: YuanRateInput = {
    rate,
    note: input.note?.trim() ?? "",
  };

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/yuan-rates/${encodeURIComponent(trimmedId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui kurs Yuan.",
      };
    }

    revalidatePath("/admin/yuan-rates");
    revalidatePath("/admin");
    revalidatePath("/admin/products/new");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteYuanRateAction(
  id: string
): Promise<YuanRateActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return {
      success: false,
      error: "ID kurs Yuan tidak valid.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/yuan-rates/${encodeURIComponent(trimmedId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghapus data kurs Yuan.",
      };
    }

    revalidatePath("/admin/yuan-rates");
    revalidatePath("/admin");
    revalidatePath("/admin/products/new");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
