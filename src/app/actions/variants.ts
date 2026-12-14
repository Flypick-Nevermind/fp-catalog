"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import {
  BackendVariantOut,
  mapBackendVariant,
  mapBackendVariants,
  validateAndBuildVariantPayload,
  VariantFormInput,
} from "@/lib/variant-utils";
import { ProductVariant } from "@/types/database";

export type { VariantFormInput };

export interface VariantActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

function revalidateVariantPaths(productId: string, productSlug?: string | null) {
  revalidateTag("public-products");
  revalidatePath("/");
  revalidatePath("/catalog");
  revalidatePath("/admin/products");
  revalidatePath(`/admin/products/${productId}`);
  if (productSlug) {
    revalidatePath(`/product/${productSlug}`);
  }
}

export async function listProductVariantsAction(
  productId: string
): Promise<VariantActionResult<ProductVariant[]>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }
  if (!productId?.trim()) {
    return { success: false, error: "ID produk tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(productId)}/variants`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const parsed = await parseApiResponse<unknown>(res);
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar varian produk.",
      };
    }

    let rawJson: unknown = null;
    try {
      rawJson = await res.json();
    } catch {
      rawJson = null;
    }

    const listPayload = Array.isArray(rawJson)
      ? rawJson
      : rawJson &&
          typeof rawJson === "object" &&
          "success" in rawJson &&
          (rawJson as { success?: boolean }).success
        ? (rawJson as { data?: unknown }).data
        : null;

    if (!listPayload && rawJson && typeof rawJson === "object" && "error" in rawJson) {
      const errObj = (rawJson as { error?: { message?: string } }).error;
      return {
        success: false,
        error: errObj?.message || "Gagal memuat daftar varian produk.",
      };
    }

    return {
      success: true,
      data: mapBackendVariants(listPayload, productId, {
        preferDisplayPrice: false,
      }),
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createProductVariantAction(
  productId: string,
  input: VariantFormInput,
  productSlug?: string | null
): Promise<VariantActionResult<ProductVariant | null>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }
  if (!productId?.trim()) {
    return { success: false, error: "ID produk tidak valid." };
  }

  const built = validateAndBuildVariantPayload(input, { isUpdate: false });
  if (built.error || !built.payload) {
    return {
      success: false,
      error: built.error || "Data varian tidak valid.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(productId)}/variants`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(built.payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<BackendVariantOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menambahkan varian produk.",
      };
    }

    revalidateVariantPaths(productId, productSlug);
    return {
      success: true,
      data: parsed.data
        ? mapBackendVariant(parsed.data, productId, {
            preferDisplayPrice: false,
          })
        : null,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateProductVariantAction(
  variantId: string,
  productId: string,
  input: VariantFormInput,
  productSlug?: string | null
): Promise<VariantActionResult<ProductVariant | null>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }
  if (!variantId?.trim() || !productId?.trim()) {
    return { success: false, error: "ID varian atau produk tidak valid." };
  }

  const built = validateAndBuildVariantPayload(input, { isUpdate: true });
  if (built.error || !built.payload) {
    return {
      success: false,
      error: built.error || "Data varian tidak valid.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/variants/${encodeURIComponent(variantId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(built.payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<BackendVariantOut>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui varian produk.",
      };
    }

    revalidateVariantPaths(productId, productSlug);
    return {
      success: true,
      data: parsed.data
        ? mapBackendVariant(parsed.data, productId, {
            preferDisplayPrice: false,
          })
        : null,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteProductVariantAction(
  variantId: string,
  productId: string,
  productSlug?: string | null
): Promise<VariantActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }
  if (!variantId?.trim() || !productId?.trim()) {
    return { success: false, error: "ID varian atau produk tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/variants/${encodeURIComponent(variantId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    if (res.status === 204) {
      revalidateVariantPaths(productId, productSlug);
      return { success: true };
    }

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghapus varian produk.",
      };
    }

    revalidateVariantPaths(productId, productSlug);
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
