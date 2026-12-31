"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Handshake,
  Loader2,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  createThirdPartyAction,
  deleteThirdPartyAction,
  listThirdPartiesAction,
  type ThirdPartyDataPair,
  type ThirdPartyOut,
  updateThirdPartyAction,
} from "@/app/actions/third-parties";
import Skeleton from "@/components/atoms/Skeleton";
import { formatDateWIB } from "@/lib/utils";

interface AdminThirdPartiesManagerProps {
  initialItems: ThirdPartyOut[];
  initialError?: string | null;
}

export default function AdminThirdPartiesManager({
  initialItems,
  initialError = null,
}: AdminThirdPartiesManagerProps) {
  const [items, setItems] = useState<ThirdPartyOut[]>(initialItems);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ThirdPartyOut | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [dataPairs, setDataPairs] = useState<ThirdPartyDataPair[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Modal Delete
  const [deletingTarget, setDeletingTarget] = useState<ThirdPartyOut | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const reloadList = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await listThirdPartiesAction();
      if (!res.success) {
        const msg = res.error || "Gagal memuat daftar third party.";
        setError(msg);
        toast.error(msg);
        return;
      }
      setItems(res.data || []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setIsLoading(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const baseMatch = [item.name, item.phone, item.description]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
      if (baseMatch) return true;
      return (item.data || []).some(
        (pair) =>
          pair.key.toLowerCase().includes(q) ||
          pair.value.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery]);

  const openCreateModal = () => {
    setEditingItem(null);
    setName("");
    setPhone("");
    setDescription("");
    setDataPairs([{ key: "", value: "" }]);
    setIsModalOpen(true);
  };

  const openEditModal = (item: ThirdPartyOut) => {
    setEditingItem(item);
    setName(item.name || "");
    setPhone(item.phone || "");
    setDescription(item.description || "");
    setDataPairs(
      item.data && item.data.length > 0
        ? item.data.map((d) => ({ key: d.key, value: d.value }))
        : [{ key: "", value: "" }]
    );
    setIsModalOpen(true);
  };

  const handlePairChange = (
    idx: number,
    field: "key" | "value",
    val: string
  ) => {
    setDataPairs((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleAddPair = () => {
    setDataPairs((prev) => [...prev, { key: "", value: "" }]);
  };

  const handleRemovePair = (idx: number) => {
    setDataPairs((prev) =>
      prev.length <= 1 ? [{ key: "", value: "" }] : prev.filter((_, i) => i !== idx)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nama partner wajib diisi.");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        description: description.trim(),
        data: dataPairs.filter((p) => p.key.trim() || p.value.trim()),
      };

      const res = editingItem
        ? await updateThirdPartyAction(editingItem.id, payload)
        : await createThirdPartyAction(payload);

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan data partner.");
        return;
      }

      toast.success(
        editingItem
          ? "Partner berhasil diperbarui."
          : "Partner baru berhasil ditambahkan."
      );
      setIsModalOpen(false);
      await reloadList();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setIsDeleting(true);
    try {
      const res = await deleteThirdPartyAction(deletingTarget.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus partner.");
        return;
      }
      toast.success(`Partner "${deletingTarget.name}" dihapus.`);
      setDeletingTarget(null);
      await reloadList();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            <Handshake className="h-5 w-5 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Master Partner (Third Party)</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Kelola data jastiper, shopper, atau shipper pihak ketiga untuk ditugaskan ke PO Batch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void reloadList()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Partner</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama partner, nomor HP, atau info tambahan..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Partner</th>
                <th className="px-5 py-3">Telepon / WA</th>
                <th className="px-5 py-3">Deskripsi</th>
                <th className="px-5 py-3">Info Tambahan</th>
                <th className="px-5 py-3">Diperbarui</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`}>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-32" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-28" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-48" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-36" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <Skeleton className="h-7 w-14 rounded-lg" />
                        <Skeleton className="h-7 w-14 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-xs text-slate-500"
                  >
                    {items.length === 0
                      ? "Belum ada partner third party yang terdaftar."
                      : "Tidak ada partner yang cocok dengan pencarian."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                      {item.name}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      {item.phone ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {item.phone}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="max-w-xs px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      <p className="line-clamp-2">{item.description || "-"}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      {item.data && item.data.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {item.data.map((pair, i) => (
                            <span
                              key={`${item.id}-pair-${i}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <span className="font-semibold text-slate-500 dark:text-slate-400">
                                {pair.key}:
                              </span>
                              <span>{pair.value}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-[11px] text-slate-500">
                      {formatDateWIB(item.updated_at || item.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTarget(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Create / Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingItem ? "Edit Partner Third Party" : "Tambah Partner Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nama Partner *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Jastiper China A"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nomor HP / WhatsApp
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Contoh: 6281234567890"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Deskripsi / Jalur
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Jastiper + shipper jalur utama Guangzhou"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Info Tambahan (Key - Value)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddPair}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Tambah Baris</span>
                  </button>
                </div>

                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {dataPairs.map((pair, idx) => (
                    <div key={`pair-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={pair.key}
                        onChange={(e) =>
                          handlePairChange(idx, "key", e.target.value)
                        }
                        placeholder="Key (mis. wechat)"
                        className="w-1/3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="text"
                        value={pair.value}
                        onChange={(e) =>
                          handlePairChange(idx, "value", e.target.value)
                        }
                        placeholder="Value (mis. @jastiper_cn)"
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePair(idx)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                        title="Hapus baris"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                  {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingItem ? "Simpan Perubahan" : "Simpan"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirm Delete */}
      {deletingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hapus Partner?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Partner{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {deletingTarget.name}
              </span>{" "}
              akan dihapus (soft delete). Data historis PO batch sebelumnya tetap aman.
            </p>
            <div className="mt-4 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
