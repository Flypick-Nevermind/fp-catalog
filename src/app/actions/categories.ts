"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import { Category } from "@/types/database";

export interface CategoryActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

interface BackendCategoryOut {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  parent_name?: string | null;
  product_count?: number;
  created_at?: string;
}

function mapCategoryOut(item: BackendCategoryOut): Category {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    parent_id: item.parent_id ?? null,
    product_count:
      typeof item.product_count === "number" ? item.product_count : undefined,
    created_at: item.created_at || new Date().toISOString(),
  };
}

export async function listAdminCategoriesAction(): Promise<
  CategoryActionResult<Category[]>
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/categories`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<BackendCategoryOut[]>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar kategori.",
      };
    }

    const categories = Array.isArray(parsed.data)
      ? parsed.data.map(mapCategoryOut)
      : [];

    return { success: true, data: categories };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createCategoryAction(
  name: string,
  parentId?: string | null
): Promise<
  CategoryActionResult<{
    id: string;
    name: string;
    slug: string;
    parent_id: string | null;
  }>
> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const trimmedName = name.trim();
  if (trimmedName.length < 2) {
    return { success: false, error: "Nama kategori minimal 2 karakter." };
  }

  const normalizedParentId = parentId?.trim() || null;

  try {
    const body: { name: string; parent_id?: string } = {
      name: trimmedName,
    };
    if (normalizedParentId) {
      body.parent_id = normalizedParentId;
    }

    const res = await fetch(`${getApiBaseUrl()}/admin/categories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<
      Partial<BackendCategoryOut> & { category?: BackendCategoryOut }
    >(res);

    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat kategori.",
      };
    }

    let created = parsed.data?.category ?? parsed.data;
    if (!created?.id) {
      const listRes = await listAdminCategoriesAction();
      const matched = listRes.data?.find(
        (c) =>
          c.name.toLowerCase() === trimmedName.toLowerCase() &&
          (c.parent_id ?? null) === normalizedParentId
      );
      if (matched) {
        created = matched;
      }
    }

    revalidateTag("public-categories");
    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return {
      success: true,
      data: created?.id
        ? {
            id: created.id,
            name: created.name || trimmedName,
            slug: created.slug || "",
            parent_id: created.parent_id ?? normalizedParentId,
          }
        : undefined,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateCategoryAction(
  categoryId: string,
  newName: string
): Promise<CategoryActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const trimmedId = categoryId?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID kategori tidak valid." };
  }

  const trimmedName = newName.trim();
  if (trimmedName.length < 2) {
    return { success: false, error: "Nama kategori minimal 2 karakter." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/categories/${encodeURIComponent(trimmedId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ name: trimmedName }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengubah nama kategori.",
      };
    }

    revalidateTag("public-categories");
    revalidateTag("public-products");
    revalidatePath("/", "layout");
    revalidatePath("/catalog");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteCategoryAction(
  categoryId: string
): Promise<CategoryActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const trimmedId = categoryId?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID kategori tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/categories/${encodeURIComponent(trimmedId)}`,
      {
        method: "DELETE",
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
        error: parsed.errorMessage || "Gagal menghapus kategori.",
      };
    }

    revalidateTag("public-categories");
    revalidateTag("public-products");
    revalidatePath("/", "layout");
    revalidatePath("/catalog");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
