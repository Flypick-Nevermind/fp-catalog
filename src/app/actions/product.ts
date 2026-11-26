"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseAdmin } from "@/lib/supabase";
import { verifyAdminSession } from "@/app/actions/auth";
import { slugify } from "@/lib/utils";
import {
  generateClipEmbeddingsMap,
  generateImageEmbeddingsMap,
} from "@/lib/jina-embeddings";
import { Category, Product } from "@/types/database";
import {
  getInclusiveCategoryIds,
  isCategoryOrParentSub200g,
} from "@/lib/category-utils";
import {
  DEFAULT_CALC_WEIGHT_GRAMS,
  DEFAULT_RATE_PER_KG,
  DEFAULT_YUAN_MULTIPLIER,
  extractJastipCalcMeta,
  extractSpecWeightGrams,
  computeJastipFinalPrice,
  isSub200gCategory,
  attachJastipCalcMeta,
  getPublicAttributes,
} from "@/lib/jastip-calc";

const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2, "Nama produk minimal 2 karakter"),
  slug: z.string().min(2, "Slug produk wajib diisi"),
  description: z.string().optional().default(""),
  source_url: z.string().optional().default(""),
  price: z.coerce.number().min(0, "Harga tidak boleh negatif"),
  actual_weight_grams: z.coerce.number().min(0).optional(),
  weight_grams: z.coerce.number().min(0).optional(),
  yuan_price: z.coerce.number().min(0).optional(),
  yuan_multiplier: z.coerce.number().min(0).optional(),
  rate_per_kg: z.coerce.number().min(0).optional(),
  use_auto_calc: z.boolean().optional(),
  category_id: z.string().nullable().optional(),
  status: z.enum(["published", "draft"]),
  attributes: z
    .array(
      z.object({
        key: z.string().trim().min(1, "Nama spesifikasi wajib diisi"),
        value: z.string().trim().min(1, "Nilai spesifikasi wajib diisi"),
      })
    )
    .default([]),
  images: z
    .array(
      z.object({
        image_url: z.string().url("URL gambar tidak valid"),
        is_primary: z.boolean(),
        order_index: z.number().int().min(0),
      })
    )
    .min(1, "Minimal unggah 1 foto produk"),
});

export type SaveProductPayload = z.infer<typeof productSchema>;

export interface ActionResponse<T = unknown> {
  success: boolean;
  error?: string;
  data?: T;
}

/**
 * Mengambil data produk & daftar kategori paling mutakhir langsung dari database
 * untuk sinkronisasi antar multi-user (menghindari Router Cache di browser).
 */
export async function getLatestProductAndCategoriesAction(
  productId?: string
): Promise<
  ActionResponse<{
    product: Product | null;
    categories: Category[];
  }>
> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak." };
    }

    const supabase = createSupabaseAdmin();

    const categoriesPromise = supabase
      .from("categories")
      .select("*")
      .order("name", { ascending: true });

    const productPromise = productId
      ? supabase
          .from("products")
          .select(
            `
            *,
            categories (id, name, slug, parent_id),
            product_images (id, product_id, image_url, is_primary, order_index)
          `
          )
          .eq("id", productId)
          .single()
      : Promise.resolve({ data: null, error: null });

    const [{ data: categoriesData }, { data: productData }] =
      await Promise.all([categoriesPromise, productPromise]);

    return {
      success: true,
      data: {
        product: (productData as Product) || null,
        categories: (categoriesData as Category[]) || [],
      },
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memuat data terbaru.",
    };
  }
}

/**
 * Menyimpan produk baru atau memperbarui produk beserta relasi `product_images` secara atomik/transaksional.
 */
export async function saveProductAction(
  payload: SaveProductPayload
): Promise<ActionResponse<{ id: string; slug: string }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    const parsed = productSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return {
        success: false,
        error: firstIssue?.message || "Data form produk tidak valid.",
      };
    }

    const data = parsed.data;
    const normalizedSlug = slugify(data.slug || data.name);
    const supabase = createSupabaseAdmin();

    const cleanAttributes = getPublicAttributes(data.attributes);
    const sourceUrl = (data.source_url || "").trim();
    const actualWeightGrams =
      typeof data.actual_weight_grams === "number" &&
      data.actual_weight_grams > 0
        ? Math.round(data.actual_weight_grams)
        : extractSpecWeightGrams(cleanAttributes);
    const calcWeightGrams =
      typeof data.weight_grams === "number" && data.weight_grams >= 0
        ? Math.round(data.weight_grams)
        : DEFAULT_CALC_WEIGHT_GRAMS;
    const yuanPrice = Number(data.yuan_price) || 0;
    const yuanMultiplier =
      Number(data.yuan_multiplier) > 0
        ? Number(data.yuan_multiplier)
        : DEFAULT_YUAN_MULTIPLIER;
    const ratePerKg =
      typeof data.rate_per_kg === "number" && data.rate_per_kg >= 0
        ? Number(data.rate_per_kg)
        : DEFAULT_RATE_PER_KG;

    const fallbackAttributesWithMeta = attachJastipCalcMeta(cleanAttributes, {
      useAutoCalc: data.use_auto_calc ?? true,
      actualWeightGrams,
      weightGrams: calcWeightGrams,
      yuanPrice,
      yuanMultiplier,
      ratePerKg,
      sourceUrl,
    });

    // Pastikan tepat satu gambar ditandai is_primary
    const hasPrimary = data.images.some((img) => img.is_primary);
    const normalizedImages = data.images.map((img, idx) => ({
      image_url: img.image_url,
      is_primary: hasPrimary ? img.is_primary : idx === 0,
      order_index: idx,
    }));

    let productId = data.id;

    if (productId) {
      // UPDATE EXISTING PRODUCT (Utamakan kolom khusus di tabel products)
      let { error: updateError } = await supabase
        .from("products")
        .update({
          name: data.name,
          slug: normalizedSlug,
          description: data.description,
          source_url: sourceUrl,
          price: data.price,
          actual_weight_grams: actualWeightGrams,
          weight_grams: calcWeightGrams,
          yuan_price: yuanPrice,
          yuan_multiplier: yuanMultiplier,
          rate_per_kg: ratePerKg,
          category_id: data.category_id || null,
          attributes: cleanAttributes,
          status: data.status,
        })
        .eq("id", productId);

      // Fallback otomatis jika migrasi SQL belum dijalankan di Supabase
      if (
        updateError &&
        (updateError.code === "PGRST204" ||
          updateError.code === "42703" ||
          updateError.message.includes("column"))
      ) {
        const retry = await supabase
          .from("products")
          .update({
            name: data.name,
            slug: normalizedSlug,
            description: data.description,
            price: data.price,
            category_id: data.category_id || null,
            attributes: fallbackAttributesWithMeta,
            status: data.status,
          })
          .eq("id", productId);
        updateError = retry.error;
      }

      if (updateError) {
        if (updateError.code === "23505") {
          return {
            success: false,
            error: "Slug produk sudah digunakan oleh produk lain.",
          };
        }
        throw new Error(updateError.message);
      }

      // Ambil embedding yang sudah ada agar foto lama tidak perlu di-generate ulang
      const existingEmbeddings = new Map<string, string>();
      const existingClipEmbeddings = new Map<string, string>();
      try {
        const { data: oldImages } = await supabase
          .from("product_images")
          .select("image_url, embedding, embedding_clip")
          .eq("product_id", productId);
        for (const row of oldImages || []) {
          if (row.image_url && row.embedding) {
            existingEmbeddings.set(row.image_url, row.embedding as string);
          }
          if (row.image_url && row.embedding_clip) {
            existingClipEmbeddings.set(
              row.image_url,
              row.embedding_clip as string
            );
          }
        }
      } catch {
        // Abaikan jika kolom embedding belum dimigrasi
      }

      // Ganti relasi product_images secara bersih
      const { error: deleteImagesError } = await supabase
        .from("product_images")
        .delete()
        .eq("product_id", productId);

      if (deleteImagesError) {
        throw new Error(`Gagal memperbarui galeri: ${deleteImagesError.message}`);
      }

      const imagesToInsert = normalizedImages.map((img) => ({
        product_id: productId!,
        image_url: img.image_url,
        is_primary: img.is_primary,
        order_index: img.order_index,
      }));

      const { error: insertImagesError } = await supabase
        .from("product_images")
        .insert(imagesToInsert);

      if (insertImagesError) {
        throw new Error(`Gagal menyimpan foto produk: ${insertImagesError.message}`);
      }

      // Sinkronkan embedding gambar (pakai cache lama + generate hanya untuk foto utama baru)
      try {
        const urlsToEmbed = normalizedImages
          .filter((img) => img.is_primary && !existingEmbeddings.has(img.image_url))
          .map((img) => img.image_url);
        const newEmbeddings = await generateImageEmbeddingsMap(urlsToEmbed);

        const merged = new Map<string, string>(existingEmbeddings);
        newEmbeddings.forEach((vec, url) => merged.set(url, vec));

        await Promise.all(
          Array.from(merged.entries()).map(([url, vec]) =>
            supabase
              .from("product_images")
              .update({ embedding: vec })
              .eq("product_id", productId!)
              .eq("image_url", url)
          )
        );
      } catch {
        // Abaikan jika kolom embedding belum tersedia atau API gagal
      }

      // Sinkronkan embedding_clip (self-hosted, semua foto) jika SELF_HOSTED_EMBEDDING_URL aktif
      try {
        const urlsToEmbedClip = normalizedImages
          .map((img) => img.image_url)
          .filter((url) => !existingClipEmbeddings.has(url));
        const newClipEmbeddings = await generateClipEmbeddingsMap(
          urlsToEmbedClip
        );

        const mergedClip = new Map<string, string>(existingClipEmbeddings);
        newClipEmbeddings.forEach((vec, url) => mergedClip.set(url, vec));

        await Promise.all(
          Array.from(mergedClip.entries()).map(([url, vec]) =>
            supabase
              .from("product_images")
              .update({ embedding_clip: vec })
              .eq("product_id", productId!)
              .eq("image_url", url)
          )
        );
      } catch {
        // Abaikan jika kolom embedding_clip belum tersedia atau server belum aktif
      }
    } else {
      // INSERT NEW PRODUCT (Utamakan kolom khusus di tabel products)
      let { data: insertedProduct, error: insertError } = await supabase
        .from("products")
        .insert({
          name: data.name,
          slug: normalizedSlug,
          description: data.description,
          source_url: sourceUrl,
          price: data.price,
          actual_weight_grams: actualWeightGrams,
          weight_grams: calcWeightGrams,
          yuan_price: yuanPrice,
          yuan_multiplier: yuanMultiplier,
          rate_per_kg: ratePerKg,
          category_id: data.category_id || null,
          attributes: cleanAttributes,
          status: data.status,
        })
        .select("id, slug")
        .single();

      // Fallback otomatis jika migrasi SQL belum dijalankan di Supabase
      if (
        insertError &&
        (insertError.code === "PGRST204" ||
          insertError.code === "42703" ||
          insertError.message.includes("column"))
      ) {
        const retry = await supabase
          .from("products")
          .insert({
            name: data.name,
            slug: normalizedSlug,
            description: data.description,
            price: data.price,
            category_id: data.category_id || null,
            attributes: fallbackAttributesWithMeta,
            status: data.status,
          })
          .select("id, slug")
          .single();
        insertedProduct = retry.data;
        insertError = retry.error;
      }

      if (insertError || !insertedProduct) {
        if (insertError?.code === "23505") {
          return {
            success: false,
            error: "Slug produk sudah digunakan. Gunakan nama atau slug yang berbeda.",
          };
        }
        throw new Error(insertError?.message || "Gagal membuat produk baru.");
      }

      productId = insertedProduct.id;

      const imagesToInsert = normalizedImages.map((img) => ({
        product_id: productId!,
        image_url: img.image_url,
        is_primary: img.is_primary,
        order_index: img.order_index,
      }));

      const { error: insertImagesError } = await supabase
        .from("product_images")
        .insert(imagesToInsert);

      // Rollback manual jika insert gambar gagal agar tetap atomic
      if (insertImagesError) {
        await supabase.from("products").delete().eq("id", productId);
        throw new Error(
          `Gagal menyimpan foto produk (transaksi dibatalkan): ${insertImagesError.message}`
        );
      }

      // Generate embedding visual untuk foto utama produk baru secara non-blocking terhadap error
      try {
        const primaryUrls = normalizedImages
          .filter((img) => img.is_primary)
          .map((img) => img.image_url);
        const newEmbeddings = await generateImageEmbeddingsMap(primaryUrls);
        await Promise.all(
          Array.from(newEmbeddings.entries()).map(([url, vec]) =>
            supabase
              .from("product_images")
              .update({ embedding: vec })
              .eq("product_id", productId!)
              .eq("image_url", url)
          )
        );
      } catch {
        // Abaikan jika kolom embedding belum tersedia atau API gagal
      }

      // Generate embedding_clip (self-hosted, semua foto) jika SELF_HOSTED_EMBEDDING_URL aktif
      try {
        const clipEmbeddings = await generateClipEmbeddingsMap(
          normalizedImages.map((img) => img.image_url)
        );
        await Promise.all(
          Array.from(clipEmbeddings.entries()).map(([url, vec]) =>
            supabase
              .from("product_images")
              .update({ embedding_clip: vec })
              .eq("product_id", productId!)
              .eq("image_url", url)
          )
        );
      } catch {
        // Abaikan jika kolom embedding_clip belum tersedia atau server belum aktif
      }
    }

    // Revalidate seluruh rute publik & admin agar user lain langsung mendapat data terbaru
    revalidatePath("/", "layout");
    revalidatePath(`/product/${normalizedSlug}`);
    revalidatePath("/admin", "layout");
    revalidatePath(`/admin/products/${productId}`);
    revalidatePath("/admin/products/new");

    return {
      success: true,
      data: { id: productId!, slug: normalizedSlug },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan pada server.";
    return { success: false, error: message };
  }
}

/**
 * Menghapus produk beserta file gambarnya di Supabase Storage (`product-media`).
 */
export async function deleteProductAction(
  productId: string
): Promise<ActionResponse> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    const supabase = createSupabaseAdmin();

    // Ambil daftar URL gambar sebelum produk dihapus untuk membersihkan storage
    const { data: images } = await supabase
      .from("product_images")
      .select("image_url")
      .eq("product_id", productId);

    const { error: deleteError } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);

    if (deleteError) {
      throw new Error(deleteError.message);
    }

    // Hapus objek dari bucket product-media hanya jika tidak dipakai oleh produk hasil duplikat lain
    if (images && images.length > 0) {
      const urlsToCheck = images.map((i) => i.image_url);
      const { data: stillUsed } = await supabase
        .from("product_images")
        .select("image_url")
        .in("image_url", urlsToCheck);

      const usedSet = new Set((stillUsed || []).map((u) => u.image_url));

      const storagePaths = images
        .filter((img) => !usedSet.has(img.image_url))
        .map((img) => {
          const marker = "/storage/v1/object/public/product-media/";
          const idx = img.image_url.indexOf(marker);
          return idx !== -1
            ? decodeURIComponent(img.image_url.slice(idx + marker.length))
            : null;
        })
        .filter((p): p is string => Boolean(p));

      if (storagePaths.length > 0) {
        await supabase.storage.from("product-media").remove(storagePaths);
      }
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghapus produk.";
    return { success: false, error: message };
  }
}

/**
 * Mengubah status produk (Published <-> Draft) secara instan dengan 1 klik dari tabel Admin.
 */
export async function toggleProductStatusAction(
  productId: string,
  newStatus: "published" | "draft"
): Promise<ActionResponse> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    const supabase = createSupabaseAdmin();

    const { data: updated, error } = await supabase
      .from("products")
      .update({ status: newStatus })
      .eq("id", productId)
      .select("slug")
      .single();

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/", "layout");
    if (updated?.slug) {
      revalidatePath(`/product/${updated.slug}`);
    }
    revalidatePath("/admin", "layout");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Gagal mengubah status produk.",
    };
  }
}

/**
 * Menduplikasi produk beserta spesifikasi dan referensi fotonya (status awal: Draft).
 */
export async function duplicateProductAction(
  productId: string
): Promise<ActionResponse<{ id: string; name: string }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    const supabase = createSupabaseAdmin();

    // 1. Ambil produk sumber beserta fotonya
    const { data: sourceProduct, error: fetchErr } = await supabase
      .from("products")
      .select(
        `
        *,
        product_images (image_url, is_primary, order_index)
      `
      )
      .eq("id", productId)
      .single();

    if (fetchErr || !sourceProduct) {
      return {
        success: false,
        error: "Produk yang ingin diduplikasi tidak ditemukan.",
      };
    }

    const shortCode = Math.random().toString(36).substring(2, 6);
    const clonedName = `${sourceProduct.name} (Copy)`;
    const clonedSlug = `${slugify(sourceProduct.slug)}-copy-${shortCode}`;
    const sourceMeta = extractJastipCalcMeta(
      sourceProduct as unknown as Product
    );
    const cleanSourceAttrs = getPublicAttributes(sourceProduct.attributes);

    // 2. Insert produk baru dengan status 'draft' agar admin dapat mengecek dulu
    let { data: newProduct, error: insertErr } = await supabase
      .from("products")
      .insert({
        name: clonedName,
        slug: clonedSlug,
        description: sourceProduct.description || "",
        source_url: sourceProduct.source_url || sourceMeta.sourceUrl || "",
        price: sourceProduct.price,
        actual_weight_grams: sourceMeta.actualWeightGrams,
        weight_grams: sourceMeta.weightGrams,
        yuan_price: sourceMeta.yuanPrice,
        yuan_multiplier: sourceMeta.yuanMultiplier,
        rate_per_kg: sourceMeta.ratePerKg,
        category_id: sourceProduct.category_id,
        attributes: cleanSourceAttrs,
        status: "draft",
      })
      .select("id, name")
      .single();

    if (
      insertErr &&
      (insertErr.code === "PGRST204" ||
        insertErr.code === "42703" ||
        insertErr.message.includes("column"))
    ) {
      const retry = await supabase
        .from("products")
        .insert({
          name: clonedName,
          slug: clonedSlug,
          description: sourceProduct.description || "",
          price: sourceProduct.price,
          category_id: sourceProduct.category_id,
          attributes: sourceProduct.attributes || [],
          status: "draft",
        })
        .select("id, name")
        .single();
      newProduct = retry.data;
      insertErr = retry.error;
    }

    if (insertErr || !newProduct) {
      throw new Error(insertErr?.message || "Gagal menduplikasi produk.");
    }

    // 3. Salin daftar foto produk jika ada
    const sourceImages = sourceProduct.product_images as
      | { image_url: string; is_primary: boolean; order_index: number }[]
      | undefined;

    if (sourceImages && sourceImages.length > 0) {
      const imagesToInsert = sourceImages.map((img) => ({
        product_id: newProduct.id,
        image_url: img.image_url,
        is_primary: img.is_primary,
        order_index: img.order_index,
      }));

      await supabase.from("product_images").insert(imagesToInsert);
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { id: newProduct.id, name: newProduct.name },
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menduplikasi produk.",
    };
  }
}

/**
 * Membuat kategori baru (atau sub-kategori jika parentId diisi) secara cepat.
 */
export async function createCategoryAction(
  name: string,
  parentId?: string | null
): Promise<
  ActionResponse<{
    id: string;
    name: string;
    slug: string;
    parent_id: string | null;
  }>
> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak." };
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      return { success: false, error: "Nama kategori minimal 2 karakter." };
    }

    const normalizedParentId = parentId?.trim() || null;
    const supabase = createSupabaseAdmin();

    let parentSlug: string | null = null;
    if (normalizedParentId) {
      const { data: parentRow, error: parentErr } = await supabase
        .from("categories")
        .select("id, slug, parent_id")
        .eq("id", normalizedParentId)
        .single();

      if (parentErr || !parentRow) {
        return {
          success: false,
          error: "Kategori induk yang dipilih tidak ditemukan.",
        };
      }
      if (parentRow.parent_id) {
        return {
          success: false,
          error:
            "Maksimal 2 level kategori. Pilih kategori utama sebagai induk.",
        };
      }
      parentSlug = parentRow.slug;
    }

    const baseSlug = slugify(trimmedName);
    let { data, error } = await supabase
      .from("categories")
      .insert({
        name: trimmedName,
        slug: baseSlug,
        parent_id: normalizedParentId,
      })
      .select("id, name, slug, parent_id")
      .single();

    // Jika slug bentrok dengan kategori lain dan ini sub-kategori, coba prefix slug induknya
    if (error?.code === "23505" && parentSlug) {
      const scopedSlug = `${parentSlug}-${baseSlug}`;
      const retry = await supabase
        .from("categories")
        .insert({
          name: trimmedName,
          slug: scopedSlug,
          parent_id: normalizedParentId,
        })
        .select("id, name, slug, parent_id")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      if (error?.code === "23505") {
        return { success: false, error: "Kategori tersebut sudah ada." };
      }
      throw new Error(error?.message || "Gagal menambahkan kategori.");
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal membuat kategori.",
    };
  }
}

/**
 * Mengubah nama, slug, dan opsional parent_id kategori yang sudah ada.
 */
export async function updateCategoryAction(
  categoryId: string,
  newName: string,
  parentId?: string | null
): Promise<
  ActionResponse<{
    id: string;
    name: string;
    slug: string;
    parent_id: string | null;
  }>
> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak." };
    }

    const trimmedName = newName.trim();
    if (trimmedName.length < 2) {
      return { success: false, error: "Nama kategori minimal 2 karakter." };
    }

    const supabase = createSupabaseAdmin();

    const updatePayload: {
      name: string;
      slug: string;
      parent_id?: string | null;
    } = {
      name: trimmedName,
      slug: slugify(trimmedName),
    };

    if (parentId !== undefined) {
      const normalizedParentId = parentId?.trim() || null;
      if (normalizedParentId === categoryId) {
        return {
          success: false,
          error: "Kategori tidak dapat menjadi induk bagi dirinya sendiri.",
        };
      }

      if (normalizedParentId) {
        // Pastikan kategori ini tidak punya anak (maks 2 level)
        const { count: childCount } = await supabase
          .from("categories")
          .select("id", { count: "exact", head: true })
          .eq("parent_id", categoryId);

        if ((childCount || 0) > 0) {
          return {
            success: false,
            error:
              "Kategori ini masih memiliki sub-kategori sehingga tidak bisa dijadikan sub-kategori.",
          };
        }

        const { data: parentRow } = await supabase
          .from("categories")
          .select("id, parent_id")
          .eq("id", normalizedParentId)
          .single();

        if (!parentRow) {
          return {
            success: false,
            error: "Kategori induk yang dipilih tidak ditemukan.",
          };
        }
        if (parentRow.parent_id) {
          return {
            success: false,
            error:
              "Maksimal 2 level kategori. Pilih kategori utama sebagai induk.",
          };
        }
      }

      updatePayload.parent_id = normalizedParentId;
    }

    const { data, error } = await supabase
      .from("categories")
      .update(updatePayload)
      .eq("id", categoryId)
      .select("id, name, slug, parent_id")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return {
          success: false,
          error: "Nama/slug kategori tersebut sudah digunakan.",
        };
      }
      throw new Error(error?.message || "Gagal memperbarui kategori.");
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "Gagal memperbarui kategori.",
    };
  }
}

/**
 * Menghapus kategori (produk di dalamnya akan otomatis menjadi 'Tanpa Kategori').
 * Mencegah penghapusan kategori induk jika masih memiliki sub-kategori.
 */
export async function deleteCategoryAction(
  categoryId: string
): Promise<ActionResponse> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak." };
    }

    const supabase = createSupabaseAdmin();

    // 0. Pastikan kategori ini tidak masih memiliki sub-kategori
    const { count: childCount, error: childErr } = await supabase
      .from("categories")
      .select("id", { count: "exact", head: true })
      .eq("parent_id", categoryId);

    if (childErr) {
      throw new Error(childErr.message);
    }

    if ((childCount || 0) > 0) {
      return {
        success: false,
        error:
          "Kategori induk ini masih memiliki sub-kategori. Hapus atau pindahkan sub-kategorinya terlebih dahulu.",
      };
    }

    // 1. Lepaskan relasi produk dari kategori ini terlebih dahulu (jadikan Tanpa Kategori)
    //    agar tidak terblokir Foreign Key Constraint jika DB belum memakai ON DELETE SET NULL.
    const { error: unlinkError } = await supabase
      .from("products")
      .update({ category_id: null })
      .eq("category_id", categoryId);

    if (unlinkError) {
      throw new Error(
        `Gagal melepaskan produk dari kategori: ${unlinkError.message}`
      );
    }

    // 2. Hapus kategori dan pastikan baris benar-benar terhapus
    const { data: deletedRows, error } = await supabase
      .from("categories")
      .delete()
      .eq("id", categoryId)
      .select("id");

    if (error) {
      throw new Error(error.message);
    }

    if (!deletedRows || deletedRows.length === 0) {
      throw new Error(
        "Kategori gagal dihapus atau tidak ditemukan di database."
      );
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/products/new");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus kategori.",
    };
  }
}

export interface BulkKursUpdatePayload {
  newYuanMultiplier: number;
  newRatePerKg?: number | null;
  newWeightGrams?: number | null;
  categoryId?: string | null;
}

/**
 * Mengubah Pengali Kurs Yuan (dan opsional Tarif Jastip per KG / Berat Tagihan) secara massal
 * untuk seluruh produk (atau kategori tertentu) yang memiliki data Harga Yuan (¥).
 */
export async function bulkUpdateKursAction(
  payload: BulkKursUpdatePayload
): Promise<ActionResponse<{ updatedCount: number }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    const newMultiplier = Number(payload.newYuanMultiplier);
    if (!Number.isFinite(newMultiplier) || newMultiplier <= 0) {
      return {
        success: false,
        error: "Pengali kurs Yuan harus lebih dari 0.",
      };
    }

    const customRatePerKg =
      payload.newRatePerKg !== undefined &&
      payload.newRatePerKg !== null &&
      Number(payload.newRatePerKg) > 0
        ? Number(payload.newRatePerKg)
        : null;

    const customWeightGrams =
      payload.newWeightGrams !== undefined &&
      payload.newWeightGrams !== null &&
      Number(payload.newWeightGrams) >= 0
        ? Math.max(0, Math.round(Number(payload.newWeightGrams)))
        : null;

    const supabase = createSupabaseAdmin();

    // Ambil metadata kategori terlebih dahulu (mendukung filter inklusif induk + sub-kategori dan cek Food/Snack)
    const { data: allCategoriesData } = await supabase
      .from("categories")
      .select("id, name, slug, parent_id, created_at");
    const allCategories = (allCategoriesData as Category[]) || [];

    let query = supabase.from("products").select("*");

    if (payload.categoryId && payload.categoryId !== "all") {
      if (payload.categoryId === "uncategorized") {
        query = query.is("category_id", null);
      } else {
        const inclusiveIds = Array.from(
          getInclusiveCategoryIds(allCategories, payload.categoryId)
        );
        query = query.in("category_id", inclusiveIds);
      }
    }

    const { data: products, error: fetchError } = await query;
    if (fetchError) {
      throw new Error(fetchError.message);
    }

    if (!products || products.length === 0) {
      return {
        success: false,
        error: "Tidak ada produk yang ditemukan pada filter tersebut.",
      };
    }

    let updatedCount = 0;

    // Proses pembaruan secara paralel yang aman
    await Promise.all(
      products.map(async (prod) => {
        const meta = extractJastipCalcMeta(prod as unknown as Product);
        if (!meta.useAutoCalc || meta.yuanPrice <= 0) {
          return;
        }

        const isFood = isCategoryOrParentSub200g(allCategories, prod.category_id);

        const nextRatePerKg = customRatePerKg ?? meta.ratePerKg;
        const nextWeightGrams = customWeightGrams ?? meta.weightGrams;
        const { finalPrice } = computeJastipFinalPrice(
          {
            weightGrams: nextWeightGrams,
            yuanPrice: meta.yuanPrice,
            yuanMultiplier: newMultiplier,
            ratePerKg: nextRatePerKg,
          },
          { allowSub200g: isFood }
        );

        const cleanAttrs = getPublicAttributes(prod.attributes);
        const actualWeightGrams =
          meta.actualWeightGrams > 0
            ? meta.actualWeightGrams
            : extractSpecWeightGrams(cleanAttrs);

        let { error: updateErr } = await supabase
          .from("products")
          .update({
            price: finalPrice,
            actual_weight_grams: actualWeightGrams,
            weight_grams: nextWeightGrams,
            yuan_price: meta.yuanPrice,
            yuan_multiplier: newMultiplier,
            rate_per_kg: nextRatePerKg,
            attributes: cleanAttrs,
          })
          .eq("id", prod.id);

        if (
          updateErr &&
          (updateErr.code === "PGRST204" ||
            updateErr.code === "42703" ||
            updateErr.message.includes("column"))
        ) {
          const fallbackAttrs = attachJastipCalcMeta(cleanAttrs, {
            useAutoCalc: true,
            actualWeightGrams,
            weightGrams: nextWeightGrams,
            yuanPrice: meta.yuanPrice,
            yuanMultiplier: newMultiplier,
            ratePerKg: nextRatePerKg,
          });
          const retry = await supabase
            .from("products")
            .update({
              price: finalPrice,
              attributes: fallbackAttrs,
            })
            .eq("id", prod.id);
          updateErr = retry.error;
        }

        if (!updateErr) {
          updatedCount += 1;
        }
      })
    );

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { updatedCount },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal memperbarui kurs produk secara massal.",
    };
  }
}

/**
 * Mengubah status banyak produk sekaligus (Published / Draft).
 */
export async function bulkUpdateProductStatusAction(
  productIds: string[],
  newStatus: "published" | "draft"
): Promise<ActionResponse<{ updatedCount: number }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return { success: false, error: "Pilih minimal 1 produk." };
    }

    const supabase = createSupabaseAdmin();

    const { error } = await supabase
      .from("products")
      .update({ status: newStatus })
      .in("id", productIds);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { updatedCount: productIds.length },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengubah status produk secara massal.",
    };
  }
}

/**
 * Memindahkan kategori banyak produk sekaligus.
 */
export async function bulkUpdateProductCategoryAction(
  productIds: string[],
  categoryId: string | null
): Promise<ActionResponse<{ updatedCount: number }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return { success: false, error: "Pilih minimal 1 produk." };
    }

    const supabase = createSupabaseAdmin();

    const { error } = await supabase
      .from("products")
      .update({ category_id: categoryId || null })
      .in("id", productIds);

    if (error) {
      throw new Error(error.message);
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { updatedCount: productIds.length },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal memindahkan kategori produk secara massal.",
    };
  }
}

/**
 * Menghapus banyak produk sekaligus beserta pembersihan file foto di Supabase Storage.
 */
export async function bulkDeleteProductsAction(
  productIds: string[]
): Promise<ActionResponse<{ deletedCount: number }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return { success: false, error: "Pilih minimal 1 produk." };
    }

    const supabase = createSupabaseAdmin();

    // 1. Ambil daftar URL gambar dari produk yang akan dihapus
    const { data: images } = await supabase
      .from("product_images")
      .select("image_url")
      .in("product_id", productIds);

    // 2. Hapus produk dari tabel products (otomatis menghapus product_images via CASCADE)
    const { error: deleteError } = await supabase
      .from("products")
      .delete()
      .in("id", productIds);

    if (deleteError) {
      throw new Error(deleteError.message);
    }

    // 3. Bersihkan objek gambar di bucket product-media yang tidak dipakai produk lain
    if (images && images.length > 0) {
      const uniqueUrls = Array.from(new Set(images.map((i) => i.image_url)));
      const { data: stillUsed } = await supabase
        .from("product_images")
        .select("image_url")
        .in("image_url", uniqueUrls);

      const usedSet = new Set((stillUsed || []).map((u) => u.image_url));

      const storagePaths = uniqueUrls
        .filter((url) => !usedSet.has(url))
        .map((url) => {
          const marker = "/storage/v1/object/public/product-media/";
          const idx = url.indexOf(marker);
          return idx !== -1
            ? decodeURIComponent(url.slice(idx + marker.length))
            : null;
        })
        .filter((p): p is string => Boolean(p));

      if (storagePaths.length > 0) {
        await supabase.storage.from("product-media").remove(storagePaths);
      }
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { deletedCount: productIds.length },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menghapus produk secara massal.",
    };
  }
}

/**
 * Mengubah Berat Tagihan Produk (misal diset 0 gr agar harga jual = murni harga riil Yuan)
 * secara massal untuk produk yang dipilih.
 */
export async function bulkSetProductWeightAction(
  productIds: string[],
  weightGrams: number = 0
): Promise<ActionResponse<{ updatedCount: number }>> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
    }

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return { success: false, error: "Pilih minimal 1 produk." };
    }

    const safeWeight = Math.max(0, Math.round(Number(weightGrams) || 0));
    const supabase = createSupabaseAdmin();

    // 1. Ambil data produk yang dipilih beserta seluruh kategori (untuk cek induk Food/Snack)
    const [{ data: products, error: fetchErr }, { data: allCatsData }] =
      await Promise.all([
        supabase
          .from("products")
          .select("*, categories (id, name, slug, parent_id)")
          .in("id", productIds),
        supabase
          .from("categories")
          .select("id, name, slug, parent_id, created_at"),
      ]);

    const allCats = (allCatsData as Category[]) || [];

    if (fetchErr) throw new Error(fetchErr.message);
    if (!products || products.length === 0) {
      return { success: false, error: "Produk tidak ditemukan." };
    }

    let updatedCount = 0;

    await Promise.all(
      products.map(async (prod) => {
        const meta = extractJastipCalcMeta(prod as unknown as Product);
        const cat = prod.categories as { name?: string; slug?: string } | null;
        const isFood = isCategoryOrParentSub200g(
          allCats,
          prod.category_id,
          cat?.name || cat?.slug
        );

        let finalPrice = Number(prod.price) || 0;
        if (meta.useAutoCalc && meta.yuanPrice > 0) {
          const calc = computeJastipFinalPrice(
            {
              weightGrams: safeWeight,
              yuanPrice: meta.yuanPrice,
              yuanMultiplier: meta.yuanMultiplier,
              ratePerKg: meta.ratePerKg,
            },
            { allowSub200g: isFood }
          );
          finalPrice = calc.finalPrice;
        }

        const cleanAttrs = getPublicAttributes(prod.attributes);
        const actualWeightGrams =
          meta.actualWeightGrams > 0
            ? meta.actualWeightGrams
            : extractSpecWeightGrams(cleanAttrs);

        let { error: updErr } = await supabase
          .from("products")
          .update({
            weight_grams: safeWeight,
            price: finalPrice,
            actual_weight_grams: actualWeightGrams,
            attributes: cleanAttrs,
          })
          .eq("id", prod.id);

        if (
          updErr &&
          (updErr.code === "PGRST204" ||
            updErr.code === "42703" ||
            updErr.message.includes("column"))
        ) {
          const fallbackAttrs = attachJastipCalcMeta(cleanAttrs, {
            useAutoCalc: meta.useAutoCalc,
            actualWeightGrams,
            weightGrams: safeWeight,
            yuanPrice: meta.yuanPrice,
            yuanMultiplier: meta.yuanMultiplier,
            ratePerKg: meta.ratePerKg,
            sourceUrl: meta.sourceUrl,
          });
          const retry = await supabase
            .from("products")
            .update({
              price: finalPrice,
              attributes: fallbackAttrs,
            })
            .eq("id", prod.id);
          updErr = retry.error;
        }

        if (!updErr) updatedCount++;
      })
    );

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: { updatedCount },
    };
  } catch (err) {
    console.error("bulkSetProductWeightAction error:", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengubah berat produk secara massal.",
    };
  }
}

export interface BulkImportProductItem {
  sourceUrl?: string;
  slug?: string;
  name: string;
  categoryName?: string;
  status: "published" | "draft";
  yuanPrice?: number;
  yuanMultiplier?: number;
  actualWeightGrams?: number;
  weightGrams?: number;
  ratePerKg?: number;
  finalPrice?: number;
  description?: string;
}

export interface BulkImportOptions {
  forceDraftForNew?: boolean;
}

/**
 * Server Action: Mengimpor produk secara massal dari data Excel (.xlsx / .csv)
 * - Mencocokkan produk berdasarkan `slug` atau `name` (Update jika ada, Insert jika baru)
 * - Otomatis membuat kategori baru di database jika kategori belum ada
 * - Foto pada produk yang di-update tetap utuh tidak hilang
 */
export async function bulkImportProductsAction(
  items: BulkImportProductItem[],
  options?: BulkImportOptions
): Promise<
  ActionResponse<{
    createdCount: number;
    updatedCount: number;
    totalProcessed: number;
  }>
> {
  try {
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
      return {
        success: false,
        error: "Akses ditolak: Sesi admin tidak valid.",
      };
    }

    if (!items || items.length === 0) {
      return {
        success: false,
        error: "Tidak ada data produk yang dikirim untuk diimpor.",
      };
    }

    const supabase = createSupabaseAdmin();

    // 1. Ambil seluruh kategori yang ada (mendukung hierarki "Parent > Sub")
    const { data: existingCategories, error: catError } = await supabase
      .from("categories")
      .select("id, name, slug, parent_id");

    if (catError) {
      throw new Error(`Gagal memuat kategori: ${catError.message}`);
    }

    const parentMap = new Map<string, { id: string; name: string; slug: string }>();
    const childMap = new Map<string, { id: string; name: string; parent_id: string }>();
    const anyCatMap = new Map<string, { id: string; name: string; parent_id: string | null }>();

    (existingCategories || []).forEach((c) => {
      const key = c.name.trim().toLowerCase();
      anyCatMap.set(key, { id: c.id, name: c.name, parent_id: c.parent_id || null });
      if (!c.parent_id) {
        parentMap.set(key, { id: c.id, name: c.name, slug: c.slug });
      } else {
        childMap.set(`${c.parent_id}::${key}`, {
          id: c.id,
          name: c.name,
          parent_id: c.parent_id,
        });
      }
    });

    // 2. Ambil seluruh produk yang ada untuk pencocokan slug dan nama
    const { data: existingProducts, error: prodError } = await supabase
      .from("products")
      .select("id, name, slug, attributes");

    if (prodError) {
      throw new Error(`Gagal memuat produk: ${prodError.message}`);
    }

    const slugMap = new Map<string, { id: string; name: string; slug: string; attributes?: any }>();
    const nameMap = new Map<string, { id: string; name: string; slug: string; attributes?: any }>();
    const allUsedSlugs = new Set<string>();

    (existingProducts || []).forEach((p) => {
      slugMap.set(p.slug.toLowerCase(), p);
      nameMap.set(p.name.trim().toLowerCase(), p);
      allUsedSlugs.add(p.slug.toLowerCase());
    });

    // 3. Pastikan kategori & sub-kategori (format "Parent > Sub" atau "Kategori") tersedia
    const resolveOrCreateCategory = async (rawCategory?: string): Promise<string | null> => {
      const trimmed = rawCategory?.trim();
      if (!trimmed) return null;

      if (trimmed.includes(">")) {
        const parts = trimmed.split(">").map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          const parentName = parts[0];
          const childName = parts[1];
          const parentKey = parentName.toLowerCase();
          let parentInfo = parentMap.get(parentKey);

          if (!parentInfo) {
            const pSlug = slugify(parentName);
            const { data: createdParent, error: pErr } = await supabase
              .from("categories")
              .insert({ name: parentName, slug: pSlug, parent_id: null })
              .select("id, name, slug")
              .single();
            if (!pErr && createdParent) {
              parentInfo = createdParent;
              parentMap.set(parentKey, createdParent);
              anyCatMap.set(parentKey, {
                id: createdParent.id,
                name: createdParent.name,
                parent_id: null,
              });
            }
          }

          if (parentInfo) {
            const childKey = `${parentInfo.id}::${childName.toLowerCase()}`;
            let childInfo = childMap.get(childKey);
            if (!childInfo) {
              const cBaseSlug = slugify(childName);
              let { data: createdChild, error: cErr } = await supabase
                .from("categories")
                .insert({
                  name: childName,
                  slug: cBaseSlug,
                  parent_id: parentInfo.id,
                })
                .select("id, name, parent_id")
                .single();
              if (cErr?.code === "23505") {
                const retry = await supabase
                  .from("categories")
                  .insert({
                    name: childName,
                    slug: `${parentInfo.slug}-${cBaseSlug}`,
                    parent_id: parentInfo.id,
                  })
                  .select("id, name, parent_id")
                  .single();
                createdChild = retry.data;
                cErr = retry.error;
              }
              if (!cErr && createdChild) {
                childInfo = {
                  id: createdChild.id,
                  name: createdChild.name,
                  parent_id: parentInfo.id,
                };
                childMap.set(childKey, childInfo);
                anyCatMap.set(childName.toLowerCase(), {
                  id: createdChild.id,
                  name: createdChild.name,
                  parent_id: parentInfo.id,
                });
              }
            }
            return childInfo?.id || parentInfo.id;
          }
        }
      }

      const key = trimmed.toLowerCase();
      const existing = anyCatMap.get(key);
      if (existing) return existing.id;

      const catSlug = slugify(trimmed);
      const { data: createdCat, error: insertCatErr } = await supabase
        .from("categories")
        .insert({ name: trimmed, slug: catSlug, parent_id: null })
        .select("id, name, slug")
        .single();

      if (!insertCatErr && createdCat) {
        parentMap.set(key, createdCat);
        anyCatMap.set(key, {
          id: createdCat.id,
          name: createdCat.name,
          parent_id: null,
        });
        return createdCat.id;
      }
      return null;
    };

    const resolvedCategoryCache = new Map<string, string | null>();
    for (const item of items) {
      const key = item.categoryName?.trim() || "";
      if (key && !resolvedCategoryCache.has(key)) {
        const id = await resolveOrCreateCategory(key);
        resolvedCategoryCache.set(key, id);
      }
    }

    let createdCount = 0;
    let updatedCount = 0;

    // 4. Proses update dan insert produk satu per satu
    for (const item of items) {
      const cleanName = item.name.trim();
      if (!cleanName) continue;

      const cleanSlug = item.slug ? slugify(item.slug) : "";
      const catRaw = item.categoryName?.trim() || "";
      const catNameKey = catRaw.toLowerCase();
      const targetCategoryId = catRaw
        ? resolvedCategoryCache.get(catRaw) ?? null
        : null;

      const sourceUrl = (item.sourceUrl || "").trim();
      const yuanPrice = Number(item.yuanPrice) || 0;
      const yuanMultiplier =
        Number(item.yuanMultiplier) > 0
          ? Number(item.yuanMultiplier)
          : DEFAULT_YUAN_MULTIPLIER;
      const actualWeightGrams = Math.max(0, Number(item.actualWeightGrams) || 0);
      const isFoodCategory = isSub200gCategory(item.categoryName);
      const isBagCategory = Boolean(
        catNameKey?.includes("bag") || catNameKey?.includes("tas")
      );
      const weightGrams =
        typeof item.weightGrams === "number" && item.weightGrams > 0
          ? Number(item.weightGrams)
          : item.weightGrams === 0
          ? 0
          : isBagCategory
          ? DEFAULT_CALC_WEIGHT_GRAMS
          : 0;
      const ratePerKg =
        Number(item.ratePerKg) > 0
          ? Number(item.ratePerKg)
          : DEFAULT_RATE_PER_KG;

      let finalPrice = Number(item.finalPrice) || 0;
      if (finalPrice <= 0 && yuanPrice > 0) {
        const { finalPrice: calcPrice } = computeJastipFinalPrice(
          {
            weightGrams,
            yuanPrice,
            yuanMultiplier,
            ratePerKg,
          },
          { allowSub200g: isFoodCategory }
        );
        finalPrice = calcPrice;
      }

      const description = (item.description || "").trim();

      // Cek apakah produk sudah ada (prioritaskan pencocokan via slug, lalu via nama)
      const existing =
        (cleanSlug ? slugMap.get(cleanSlug) : null) ||
        nameMap.get(cleanName.toLowerCase());

      if (existing) {
        // === UPDATE EXISTING PRODUCT ===
        const nextSlug = cleanSlug || existing.slug;
        const fallbackMeta = attachJastipCalcMeta(
          getPublicAttributes(existing.attributes),
          {
            useAutoCalc: yuanPrice > 0,
            actualWeightGrams,
            weightGrams,
            yuanPrice,
            yuanMultiplier,
            ratePerKg,
            sourceUrl,
          }
        );

        let { error: updateErr } = await supabase
          .from("products")
          .update({
            name: cleanName,
            slug: nextSlug,
            description,
            source_url: sourceUrl,
            price: finalPrice,
            actual_weight_grams: actualWeightGrams,
            weight_grams: weightGrams,
            yuan_price: yuanPrice,
            yuan_multiplier: yuanMultiplier,
            rate_per_kg: ratePerKg,
            category_id: targetCategoryId,
            status: item.status || "published",
          })
          .eq("id", existing.id);

        if (
          updateErr &&
          (updateErr.code === "PGRST204" ||
            updateErr.code === "42703" ||
            updateErr.message.includes("column"))
        ) {
          const retry = await supabase
            .from("products")
            .update({
              name: cleanName,
              slug: nextSlug,
              description,
              price: finalPrice,
              category_id: targetCategoryId,
              attributes: fallbackMeta,
              status: item.status || "published",
            })
            .eq("id", existing.id);
          updateErr = retry.error;
        }

        if (!updateErr) {
          updatedCount++;
        }
      } else {
        // === INSERT NEW PRODUCT ===
        let baseSlug = cleanSlug || slugify(cleanName);
        let uniqueSlug = baseSlug;
        let counter = 2;
        while (allUsedSlugs.has(uniqueSlug.toLowerCase())) {
          uniqueSlug = `${baseSlug}-${counter}`;
          counter++;
        }
        allUsedSlugs.add(uniqueSlug.toLowerCase());

        const newStatus = options?.forceDraftForNew
          ? "draft"
          : item.status || "published";

        const initialAttrs: any[] = [];
        if (actualWeightGrams > 0) {
          initialAttrs.push({
            key: "Weight",
            value: `${actualWeightGrams} gr`,
          });
        }

        const fallbackMeta = attachJastipCalcMeta(initialAttrs, {
          useAutoCalc: yuanPrice > 0,
          actualWeightGrams,
          weightGrams,
          yuanPrice,
          yuanMultiplier,
          ratePerKg,
          sourceUrl,
        });

        let { data: newProd, error: insertErr } = await supabase
          .from("products")
          .insert({
            name: cleanName,
            slug: uniqueSlug,
            description,
            source_url: sourceUrl,
            price: finalPrice,
            actual_weight_grams: actualWeightGrams,
            weight_grams: weightGrams,
            yuan_price: yuanPrice,
            yuan_multiplier: yuanMultiplier,
            rate_per_kg: ratePerKg,
            category_id: targetCategoryId,
            attributes: initialAttrs,
            status: newStatus,
          })
          .select("id, name, slug")
          .single();

        if (
          insertErr &&
          (insertErr.code === "PGRST204" ||
            insertErr.code === "42703" ||
            insertErr.message.includes("column"))
        ) {
          const retry = await supabase
            .from("products")
            .insert({
              name: cleanName,
              slug: uniqueSlug,
              description,
              price: finalPrice,
              category_id: targetCategoryId,
              attributes: fallbackMeta,
              status: newStatus,
            })
            .select("id, name, slug")
            .single();
          newProd = retry.data;
          insertErr = retry.error;
        }

        if (!insertErr && newProd) {
          createdCount++;
          slugMap.set(uniqueSlug.toLowerCase(), newProd);
          nameMap.set(cleanName.toLowerCase(), newProd);
        }
      }
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");

    return {
      success: true,
      data: {
        createdCount,
        updatedCount,
        totalProcessed: createdCount + updatedCount,
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal mengimpor data produk dari Excel.",
    };
  }
}
