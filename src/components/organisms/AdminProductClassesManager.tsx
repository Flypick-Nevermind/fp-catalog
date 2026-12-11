"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowRight,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createProductClassAction,
  deleteProductClassAction,
  updateProductClassAction,
} from "@/app/actions/product-classes";
import { ProductClass } from "@/types/database";

interface AdminProductClassesManagerProps {
  initialClasses: ProductClass[];
  initialError?: string | null;
}

export default function AdminProductClassesManager({
  initialClasses,
  initialError,
}: AdminProductClassesManagerProps) {
  const router = useRouter();

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProductClass | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete modal state
  const [deletingItem, setDeletingItem] = useState<ProductClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreateModal = () => {
    setEditingItem(null);
    setCode("");
    setName("");
    setDescription("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ProductClass) => {
    setEditingItem(item);
    setCode(item.code);
    setName(item.name);
    setDescription(item.description ?? "");
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (!code.trim() || !name.trim()) {
      setFormError("Kode dan nama klasifikasi wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = editingItem
        ? await updateProductClassAction(editingItem.id, {
            code,
            name,
            description,
          })
        : await createProductClassAction({ code, name, description });

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan klasifikasi produk.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      setModalOpen(false);
      toast.success(
        editingItem
          ? "Klasifikasi produk berhasil diperbarui."
          : "Klasifikasi produk baru berhasil ditambahkan."
      );
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteProductClassAction(deletingItem.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus klasifikasi produk.");
        return;
      }
      setDeletingItem(null);
      toast.success("Klasifikasi produk berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-slate-700" />
            <h1 className="text-lg font-bold text-slate-900">
              Klasifikasi Produk
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Kelompokkan produk (mis. <code className="rounded bg-slate-100 px-1 py-0.5">food-and-snack</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">branded</code>,{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">regular</code>) untuk menentukan aturan harga jual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/price-rules"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <span>Aturan Harga</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Klasifikasi</span>
          </button>
        </div>
      </div>

      {initialError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{initialError}</span>
        </div>
      )}

      {/* List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {initialClasses.length === 0 ? (
          <div className="p-10 text-center">
            <Layers className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              Belum ada klasifikasi produk
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan klasifikasi terlebih dahulu sebelum membuat aturan harga jual.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Klasifikasi Pertama</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Kode</th>
                  <th className="px-5 py-3.5">Nama</th>
                  <th className="px-5 py-3.5">Deskripsi</th>
                  <th className="px-5 py-3.5">Produk</th>
                  <th className="px-5 py-3.5">Rules</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {initialClasses.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800">
                      {item.code}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {item.name}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {item.description || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {item.product_count ?? 0}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <Link
                        href={`/admin/price-rules?class_id=${encodeURIComponent(item.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        <span>{item.rule_count ?? 0} rule</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingItem ? "Edit Klasifikasi" : "Tambah Klasifikasi"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kode (slug)
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.toLowerCase().replace(/\s+/g, "-"))
                  }
                  placeholder="mis. food-and-snack"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Klasifikasi
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="mis. Food & Snack"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Deskripsi (opsional)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Catatan singkat penggunaan klasifikasi ini"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingItem ? "Simpan Perubahan" : "Buat Klasifikasi"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Klasifikasi?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Yakin ingin menghapus klasifikasi{" "}
              <span className="font-semibold text-slate-900">
                {deletingItem.name}
              </span>{" "}
              (<code className="font-mono">{deletingItem.code}</code>)?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
