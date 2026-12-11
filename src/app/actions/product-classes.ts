"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import { ProductClass, ProductClassDetail } from "@/types/database";

function revalidateProductClassPaths() {
  revalidateTag("public-products");
  revalidatePath("/", "layout");
  revalidatePath("/catalog");
  revalidatePath("/admin/product-classes");
  revalidatePath("/admin/price-rules");
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/new");
}

export interface ProductClassInput {
  code: string;
  name: string;
  description?: string;
}

export interface ProductClassActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listAdminProductClassesAction(): Promise<
  ProductClassActionResult<ProductClass[]>
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/product-classes`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<ProductClass[]>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar klasifikasi produk.",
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

export async function getAdminProductClassDetailAction(
  id: string
): Promise<ProductClassActionResult<ProductClassDetail>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/product-classes/${encodeURIComponent(id)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<ProductClassDetail>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat detail klasifikasi produk.",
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

export async function createProductClassAction(
  input: ProductClassInput
): Promise<ProductClassActionResult<ProductClass>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const code = input.code.trim().toLowerCase();
  const name = input.name.trim();
  const description = input.description?.trim() ?? "";

  if (!code || !name) {
    return {
      success: false,
      error: "Kode dan nama klasifikasi wajib diisi.",
    };
  }

  try {
    const payload: ProductClassInput = { code, name };
    if (description) payload.description = description;

    const res = await fetch(`${getApiBaseUrl()}/admin/product-classes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<ProductClass>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat klasifikasi produk.",
      };
    }

    revalidateProductClassPaths();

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

export async function updateProductClassAction(
  id: string,
  input: ProductClassInput
): Promise<ProductClassActionResult<ProductClass>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const code = input.code.trim().toLowerCase();
  const name = input.name.trim();
  const description = input.description?.trim() ?? "";

  if (!code || !name) {
    return {
      success: false,
      error: "Kode dan nama klasifikasi wajib diisi.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/product-classes/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ code, name, description }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<ProductClass>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui klasifikasi produk.",
      };
    }

    revalidateProductClassPaths();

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

export async function deleteProductClassAction(
  id: string
): Promise<ProductClassActionResult<void>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/product-classes/${encodeURIComponent(id)}`,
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
        error: parsed.errorMessage || "Gagal menghapus klasifikasi produk.",
      };
    }

    revalidateProductClassPaths();

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
