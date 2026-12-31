"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import {
  extractPriceRuleList,
  normalizePriceRule,
  PriceRuleInput,
  validatePartialPriceRuleInput,
  validatePriceRuleInput,
} from "@/lib/price-rules-utils";
import { PriceRule } from "@/types/database";

export type { PriceRuleInput };

function revalidatePriceRulePaths() {
  revalidateTag("public-products");
  revalidatePath("/", "layout");
  revalidatePath("/catalog");
  revalidatePath("/admin/price-rules");
  revalidatePath("/admin/product-classes");
}

export interface PriceRuleActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listAdminPriceRulesAction(filters?: {
  class_id?: string;
  enabled?: boolean;
}): Promise<PriceRuleActionResult<PriceRule[]>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const params = new URLSearchParams();
  if (filters?.class_id) params.set("class_id", filters.class_id);
  if (typeof filters?.enabled === "boolean") {
    params.set("enabled", String(filters.enabled));
  }
  const qs = params.toString();

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/price-rules${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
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
        error: parsed.errorMessage || "Gagal memuat daftar price rules.",
      };
    }

    return {
      success: true,
      data: extractPriceRuleList(parsed.data),
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createPriceRuleAction(
  input: PriceRuleInput
): Promise<PriceRuleActionResult<PriceRule>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const validationError = validatePriceRuleInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const payload: Record<string, unknown> = {
    class_id: input.class_id.trim(),
    name: input.name.trim(),
    formula_type: input.formula_type,
    value: Number(input.value),
    enabled: Boolean(input.enabled),
  };
  if (input.price_min !== null) payload.price_min = Number(input.price_min);
  if (input.price_max !== null) payload.price_max = Number(input.price_max);

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/price-rules`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<Record<string, unknown>>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error:
          parsed.status === 409
            ? parsed.errorMessage ||
              "Band harga bertumpuk (overlap) dengan rule lain di klasifikasi ini."
            : parsed.errorMessage || "Gagal membuat price rule.",
      };
    }

    revalidatePriceRulePaths();

    return {
      success: true,
      data: parsed.data ? normalizePriceRule(parsed.data) : undefined,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updatePriceRuleAction(
  id: string,
  input: Partial<PriceRuleInput>
): Promise<PriceRuleActionResult<PriceRule>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const validationError = validatePartialPriceRuleInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/price-rules/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(input),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<Record<string, unknown>>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error:
          parsed.status === 409
            ? parsed.errorMessage ||
              "Band harga bertumpuk (overlap) dengan rule lain di klasifikasi ini."
            : parsed.errorMessage || "Gagal memperbarui price rule.",
      };
    }

    revalidatePriceRulePaths();

    return {
      success: true,
      data: parsed.data ? normalizePriceRule(parsed.data) : undefined,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deletePriceRuleAction(
  id: string
): Promise<PriceRuleActionResult<void>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/price-rules/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<void>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghapus price rule.",
      };
    }

    revalidatePriceRulePaths();

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export interface PriceRuleCalculateOut {
  class_id: string;
  base: number;
  display_price: number;
  matched_rule?: {
    id: string;
    name: string;
    formula_type: string;
    value: number;
  } | null;
}

export async function calculatePriceRuleAction(input: {
  class_id: string;
  value: number;
}): Promise<PriceRuleActionResult<PriceRuleCalculateOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!input.class_id || !Number.isFinite(input.value) || input.value < 0) {
    return {
      success: false,
      error: "Klasifikasi dan nominal dasar (>= 0) wajib diisi.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/price-rules/calculate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        class_id: input.class_id,
        value: input.value,
      }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<PriceRuleCalculateOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghitung preview harga.",
      };
    }

    return {
      success: true,
      data: parsed.data,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
