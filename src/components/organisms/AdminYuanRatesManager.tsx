"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Coins,
  Loader2,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  createYuanRateAction,
  deleteYuanRateAction,
  updateYuanRateAction,
  YuanRateItem,
} from "@/app/actions/yuan-rates";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminYuanRatesManagerProps {
  initialRates: YuanRateItem[];
  initialError?: string | null;
}

function formatDateTime(value?: string | null): string {
  return formatDateWIB(value ?? undefined);
}

export default function AdminYuanRatesManager({
  initialRates,
  initialError,
}: AdminYuanRatesManagerProps) {
  const router = useRouter();

  const activeRate = useMemo(
    () => initialRates.find((item) => item.is_active) ?? initialRates[0] ?? null,
    [initialRates]
  );

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createRate, setCreateRate] = useState<string>("");
  const [createNote, setCreateNote] = useState<string>("");
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit modal state
  const [editingItem, setEditingItem] = useState<YuanRateItem | null>(null);
  const [editRate, setEditRate] = useState<string>("");
  const [editNote, setEditNote] = useState<string>("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete modal state
  const [deletingItem, setDeletingItem] = useState<YuanRateItem | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreateModal = () => {
    setCreateRate(activeRate ? String(activeRate.rate) : "2800");
    setCreateNote("");
    setCreateError(null);
    setCreateOpen(true);
  };

  const openEditModal = (item: YuanRateItem) => {
    setEditingItem(item);
    setEditRate(String(item.rate));
    setEditNote(item.note ?? "");
    setEditError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createLoading) return;
    setCreateError(null);

    const parsedRate = Number(createRate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setCreateError("Nilai kurs harus berupa angka lebih dari 0.");
      return;
    }

    setCreateLoading(true);
    try {
      const res = await createYuanRateAction({
        rate: parsedRate,
        note: createNote,
      });

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan kurs Yuan baru.";
        setCreateError(msg);
        toast.error(msg);
        return;
      }

      setCreateOpen(false);
      toast.success("Kurs Yuan baru berhasil disimpan dan diaktifkan.");
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setCreateError(msg);
      toast.error(msg);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || editLoading) return;
    setEditError(null);

    const parsedRate = Number(editRate);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setEditError("Nilai kurs harus berupa angka lebih dari 0.");
      return;
    }

    setEditLoading(true);
    try {
      const res = await updateYuanRateAction(editingItem.id, {
        rate: parsedRate,
        note: editNote,
      });

      if (!res.success) {
        const msg = res.error || "Gagal memperbarui kurs Yuan.";
        setEditError(msg);
        toast.error(msg);
        return;
      }

      setEditingItem(null);
      toast.success("Data kurs Yuan berhasil diperbarui.");
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setEditError(msg);
      toast.error(msg);
    } finally {
      setEditLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem || deleteLoading) return;
    setDeleteError(null);
    setDeleteLoading(true);

    try {
      const res = await deleteYuanRateAction(deletingItem.id);

      if (!res.success) {
        const msg = res.error || "Gagal menghapus data kurs Yuan.";
        setDeleteError(msg);
        toast.error(msg);
        return;
      }

      setDeletingItem(null);
      toast.success("Data kurs Yuan berhasil dihapus.");
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleteLoading(false);
    }
  };

  const previewCreateRate = Number(createRate);
  const previewEditRate = Number(editRate);

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Kontrol Kurs Yuan (CNY → IDR)
          </h2>
          <p className="text-xs text-slate-500">
            Atur kurs aktif dan pantau riwayat perubahan kurs Yuan ke Rupiah
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>Atur Kurs Baru</span>
        </button>
      </div>

      {initialError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{initialError}</span>
        </div>
      )}

      {/* Active Rate Highlight Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-400 dark:ring-emerald-900/60">
              <Banknote className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Kurs Aktif Saat Ini
                </span>
                {activeRate?.is_active && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Aktif
                  </span>
                )}
              </div>

              {activeRate ? (
                <>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    1 CNY = {formatIDR(Number(activeRate.rate) || 0)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>
                      Catatan:{" "}
                      <span className="font-medium text-slate-700">
                        {activeRate.note || "-"}
                      </span>
                    </span>
                    <span>
                      Diperbarui:{" "}
                      <span className="font-medium text-slate-700">
                        {formatDateTime(activeRate.updated_at)}
                      </span>
                    </span>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-sm font-medium text-slate-500">
                  Belum ada kurs Yuan yang ditetapkan.
                </p>
              )}
            </div>
          </div>

          {activeRate && (
            <button
              type="button"
              onClick={() => openEditModal(activeRate)}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:self-center"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Kurs Aktif</span>
            </button>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Kurs Yuan
            </h3>
            <p className="text-[11px] text-slate-500">
              Diurutkan dari yang terbaru. Entry baru otomatis menjadi kurs
              aktif.
            </p>
          </div>
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
            {initialRates.length} data
          </span>
        </div>

        {initialRates.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Coins className="mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada riwayat kurs Yuan
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik tombol Atur Kurs Baru untuk menambahkan kurs 1 CNY → IDR.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Kurs (1 CNY)</th>
                  <th className="px-5 py-3.5">Catatan</th>
                  <th className="px-5 py-3.5">Dibuat</th>
                  <th className="px-5 py-3.5">Diperbarui</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {initialRates.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/70 ${
                      item.is_active ? "bg-emerald-50/30 dark:bg-emerald-950/20" : ""
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.is_active ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {item.is_active ? "Aktif" : "Riwayat"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {formatIDR(Number(item.rate) || 0)}
                    </td>
                    <td className="max-w-xs truncate px-5 py-3.5 text-slate-600">
                      {item.note || "-"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">
                      {formatDateTime(item.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-500">
                      {formatDateTime(item.updated_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingItem(item);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/60 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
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

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Atur Kurs Yuan Baru
                </h3>
                <p className="text-xs text-slate-500">
                  Kurs baru yang dibuat akan langsung menjadi kurs aktif
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                disabled={createLoading}
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              {createError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {createError}
                </div>
              )}

              <div>
                <label
                  htmlFor="create-yuan-rate"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Nilai Kurs (IDR per 1 CNY)
                </label>
                <input
                  id="create-yuan-rate"
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={createRate}
                  onChange={(e) => setCreateRate(e.target.value)}
                  placeholder="Contoh: 2800"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
                {Number.isFinite(previewCreateRate) && previewCreateRate > 0 && (
                  <p className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Pratinjau: 1 CNY = {formatIDR(previewCreateRate)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="create-yuan-note"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="create-yuan-note"
                  type="text"
                  value={createNote}
                  onChange={(e) => setCreateNote(e.target.value)}
                  placeholder="Contoh: Penyesuaian kurs Desember"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={createLoading}
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {createLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Simpan & Aktifkan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Kurs Yuan
                </h3>
                <p className="text-xs text-slate-500">
                  Ubah nilai kurs atau catatan pada entry ini
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                disabled={editLoading}
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="mt-4 space-y-4">
              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-yuan-rate"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Nilai Kurs (IDR per 1 CNY)
                </label>
                <input
                  id="edit-yuan-rate"
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
                {Number.isFinite(previewEditRate) && previewEditRate > 0 && (
                  <p className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Pratinjau: 1 CNY = {formatIDR(previewEditRate)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-yuan-note"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="edit-yuan-note"
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Contoh: Penyesuaian kurs"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-hidden focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={editLoading}
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {editLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Data Kurs Yuan?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Anda yakin ingin menghapus kurs{" "}
              <span className="font-semibold text-slate-900">
                1 CNY = {formatIDR(deletingItem.rate)}
              </span>
              ? Tindakan ini tidak dapat dibatalkan.
            </p>

            {deletingItem.is_active && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Entry ini sedang berstatus <strong>Aktif</strong>. Jika
                  dihapus, sistem akan beralih ke kurs aktif berikutnya (jika
                  tersedia).
                </span>
              </div>
            )}

            {deleteError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeletingItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleteLoading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
