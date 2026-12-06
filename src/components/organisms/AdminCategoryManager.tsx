"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  FolderKanban,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Category, Product } from "@/types/database";
import {
  createCategoryAction,
  updateCategoryAction,
  deleteCategoryAction,
} from "@/app/actions/categories";
import {
  buildCategoryTree,
  getParentCategories,
} from "@/lib/category-utils";

interface AdminCategoryManagerProps {
  categories: Category[];
  products: Product[];
}

export default function AdminCategoryManager({
  categories,
  products,
}: AdminCategoryManagerProps) {
  const router = useRouter();
  const newNameInputRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const getProductCount = (cat: Category) =>
    typeof cat.product_count === "number"
      ? cat.product_count
      : products.filter((p) => p.category_id === cat.id).length;

  const parentCategories = useMemo(
    () => getParentCategories(categories),
    [categories]
  );
  const categoryTree = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  );
  const flatOrderedCategories = useMemo(
    () =>
      categoryTree.flatMap(({ parent, children }) => [
        {
          cat: parent,
          isChild: false,
          hasChildren: children.length > 0,
          childrenCount: children.length,
        },
        ...children.map((child) => ({
          cat: child,
          isChild: true,
          hasChildren: false,
          childrenCount: 0,
        })),
      ]),
    [categoryTree]
  );

  // Reset newParentId jika kategori induk yang sedang dipilih sudah dihapus
  useEffect(() => {
    if (newParentId && !parentCategories.some((p) => p.id === newParentId)) {
      setNewParentId("");
    }
  }, [newParentId, parentCategories]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || isCreating) return;

    setErrorMsg(null);
    setConfirmDeleteId(null);
    setIsCreating(true);
    try {
      const res = await createCategoryAction(trimmed, newParentId || null);

      if (!res.success) {
        const msg = res.error || "Gagal menambah kategori.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      toast.success(`Kategori "${trimmed}" berhasil ditambahkan.`);
      setNewName("");
      setNewParentId("");
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsCreating(false);
    }
  };

  const handleStartEdit = (cat: Category) => {
    setErrorMsg(null);
    setConfirmDeleteId(null);
    setEditingId(cat.id);
    setEditingName(cat.name);
  };

  const handleSaveEdit = async (cat: Category) => {
    const trimmed = editingName.trim();
    if (!trimmed || isUpdating) return;
    if (trimmed === cat.name) {
      setEditingId(null);
      setEditingName("");
      return;
    }

    setErrorMsg(null);
    setIsUpdating(true);
    try {
      const res = await updateCategoryAction(cat.id, trimmed);

      if (!res.success) {
        const msg = res.error || "Gagal mengubah nama kategori.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      toast.success(`Kategori berhasil diubah menjadi "${trimmed}".`);
      setEditingId(null);
      setEditingName("");
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmDelete = async (cat: Category) => {
    if (deletingId) return;
    setErrorMsg(null);
    setDeletingId(cat.id);
    try {
      const res = await deleteCategoryAction(cat.id);

      if (!res.success) {
        const msg = res.error || "Gagal menghapus kategori.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      if (newParentId === cat.id) {
        setNewParentId("");
      }
      toast.success(`Kategori "${cat.name}" berhasil dihapus.`);
      setConfirmDeleteId(null);
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Manajemen Kategori Produk
          </h2>
          <p className="text-xs text-slate-500">
            Tambah, ubah nama, atau hapus kategori &amp; sub-kategori katalog
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
          <FolderKanban className="h-3.5 w-3.5 text-slate-500" />
          Total: {categories.length} Kategori
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {errorMsg && (
          <div className="mx-6 mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <span className="flex-1">{errorMsg}</span>
            <button
              type="button"
              aria-label="Tutup pesan error"
              onClick={() => setErrorMsg(null)}
              className="text-red-500 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="space-y-6 p-6">
              {/* Form Tambah Kategori / Sub-Kategori Baru */}
              <form
                onSubmit={handleCreate}
                className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    {newParentId ? "Tambah Sub-Kategori" : "Tambah Kategori Baru"}
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setNewParentId("")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        !newParentId
                          ? "bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Kategori Utama
                    </button>
                    <button
                      type="button"
                      disabled={parentCategories.length === 0}
                      onClick={() => {
                        if (!newParentId && parentCategories[0]) {
                          setNewParentId(parentCategories[0].id);
                        }
                      }}
                      className={`rounded-md px-2.5 py-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        newParentId
                          ? "bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Sub-Kategori
                    </button>
                  </div>
                </div>

                {newParentId && (
                  <div>
                    <label
                      htmlFor="parent-category-select"
                      className="mb-1 block text-[11px] font-semibold text-slate-500"
                    >
                      Kategori Induk
                    </label>
                    <select
                      id="parent-category-select"
                      value={newParentId}
                      onChange={(e) => setNewParentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {parentCategories.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    ref={newNameInputRef}
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={
                      newParentId
                        ? `Nama sub-kategori di dalam ${
                            parentCategories.find((p) => p.id === newParentId)
                              ?.name || "induk"
                          }...`
                        : "Ketik nama kategori utama baru..."
                    }
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isCreating || !newName.trim()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isCreating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>Tambah</span>
                  </button>
                </div>
              </form>

              {/* Daftar Kategori */}
              {flatOrderedCategories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                  Belum ada kategori. Tambahkan kategori pertama Anda di atas.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                  {flatOrderedCategories.map(
                    ({ cat, isChild, hasChildren, childrenCount }) => {
                    const isEditing = editingId === cat.id;
                    const isConfirmingDelete = confirmDeleteId === cat.id;
                    const isDeleting = deletingId === cat.id;
                    const count = getProductCount(cat);

                    return (
                      <div
                        key={cat.id}
                        className={`px-4 py-3 hover:bg-slate-50/70 ${
                          isChild ? "bg-slate-50/40 pl-8" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          {isEditing ? (
                            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                              <input
                                type="text"
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSaveEdit(cat);
                                  } else if (e.key === "Escape" && !isUpdating) {
                                    setEditingId(null);
                                  }
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isUpdating || !editingName.trim()}
                                  onClick={() => void handleSaveEdit(cat)}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                                  title="Simpan"
                                >
                                  {isUpdating ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => setEditingId(null)}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                                  title="Batal"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div>
                                <div className="flex items-center gap-2">
                                  {isChild && (
                                    <span className="text-xs font-bold text-slate-400">
                                      ↳
                                    </span>
                                  )}
                                  <span
                                    className={`text-sm font-semibold ${
                                      isChild
                                        ? "text-slate-700"
                                        : "text-slate-900"
                                    }`}
                                  >
                                    {cat.name}
                                  </span>
                                  {hasChildren && (
                                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                                      Induk
                                    </span>
                                  )}
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                    {count} produk
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  /{cat.slug}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {!isChild && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setErrorMsg(null);
                                      setEditingId(null);
                                      setConfirmDeleteId(null);
                                      setNewParentId(cat.id);
                                      setTimeout(
                                        () => newNameInputRef.current?.focus(),
                                        0
                                      );
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-900/40"
                                    title={`Tambah sub-kategori di bawah ${cat.name}`}
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Sub</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(cat)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                                  title="Ubah Nama Kategori"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => {
                                    setErrorMsg(null);
                                    setEditingId(null);
                                    setConfirmDeleteId(
                                      isConfirmingDelete ? null : cat.id
                                    );
                                  }}
                                  className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50/50 p-1.5 text-red-600 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
                                  title="Hapus Kategori"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Konfirmasi Hapus Inline (tanpa window.confirm) */}
                        {isConfirmingDelete && !isEditing && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs dark:border-red-900/50 dark:bg-red-950/30">
                            <span className="font-medium text-red-800 dark:text-red-300">
                              {hasChildren && count > 0
                                ? `Hapus "${cat.name}"? (${childrenCount} sub-kategori akan menjadi kategori utama & ${count} produk jadi Tanpa Kategori)`
                                : hasChildren
                                ? `Hapus "${cat.name}"? (${childrenCount} sub-kategori akan menjadi kategori utama)`
                                : count > 0
                                ? `Hapus "${cat.name}"? (${count} produk akan jadi Tanpa Kategori)`
                                : `Yakin ingin menghapus kategori "${cat.name}"?`}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleConfirmDelete(cat)}
                                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : null}
                                <span>Ya, Hapus</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
      </div>
    </div>
  );
}

