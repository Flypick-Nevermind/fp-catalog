"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  createPoBatchAction,
  deletePoBatchAction,
  listPoBatchOrdersAction,
  listPoBatchesAction,
  updatePoBatchAction,
} from "@/app/actions/po-batches";
import type { OrderListResponse } from "@/app/actions/orders";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import PoBatchBanner from "@/components/molecules/PoBatchBanner";
import {
  clearPoBatchClientCache,
  formatDatetimeLocalToBackend,
  getPoBatchPhase,
  toWibDatetimeLocalValue,
  type PoBatchOut,
} from "@/lib/po-batch";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminPoBatchesManagerProps {
  initialItems: PoBatchOut[];
  initialTotal: number;
  initialError?: string | null;
}

type StatusFilter = "" | "active" | "past";

export default function AdminPoBatchesManager({
  initialItems,
  initialTotal,
  initialError,
}: AdminPoBatchesManagerProps) {
  const [items, setItems] = useState<PoBatchOut[]>(initialItems);
  const [total, setTotal] = useState<number>(initialTotal);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(
    initialError ?? null
  );

  // Modal Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<PoBatchOut | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [endDateInput, setEndDateInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Konfirmasi Hapus
  const [deletingTarget, setDeletingTarget] = useState<PoBatchOut | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal Daftar Order per Batch
  const [viewingOrdersBatch, setViewingOrdersBatch] =
    useState<PoBatchOut | null>(null);
  const [batchOrders, setBatchOrders] = useState<OrderListResponse | null>(
    null
  );
  const [isLoadingBatchOrders, setIsLoadingBatchOrders] = useState(false);
  const [batchOrdersError, setBatchOrdersError] = useState<string | null>(null);

  const loadBatchOrders = async (batch: PoBatchOut, page: number = 1) => {
    setViewingOrdersBatch(batch);
    setIsLoadingBatchOrders(true);
    setBatchOrdersError(null);
    try {
      const res = await listPoBatchOrdersAction(batch.id, {
        page,
        per_page: 20,
      });
      if (!res.success || !res.data) {
        setBatchOrdersError(res.error || "Gagal memuat order pada batch ini.");
        setBatchOrders(null);
        return;
      }
      setBatchOrders(res.data);
    } catch {
      setBatchOrdersError("Gagal terhubung ke server.");
      setBatchOrders(null);
    } finally {
      setIsLoadingBatchOrders(false);
    }
  };

  const nextActiveBatch = useMemo(() => {
    const now = Date.now();
    return (
      items.find((b) => getPoBatchPhase(b, now) !== "closed") ?? null
    );
  }, [items]);

  const reloadList = async (nextStatus: StatusFilter = statusFilter) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await listPoBatchesAction({
        page: 1,
        per_page: 50,
        status: nextStatus,
      });
      if (!res.success || !res.data) {
        setLoadError(res.error || "Gagal memuat daftar jadwal PO.");
        return;
      }
      setItems(res.data.items);
      setTotal(res.data.total);
    } catch {
      setLoadError("Gagal terhubung ke server.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFilterChange = (nextStatus: StatusFilter) => {
    setStatusFilter(nextStatus);
    reloadList(nextStatus);
  };

  const openCreateModal = () => {
    setEditingBatch(null);
    setTitle("");
    setDescription("");
    setEndDateInput("");
    setIsModalOpen(true);
  };

  const openEditModal = (batch: PoBatchOut) => {
    setEditingBatch(batch);
    setTitle(batch.title);
    setDescription(batch.description || "");
    setEndDateInput(toWibDatetimeLocalValue(batch.end_date));
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanTitle = title.trim();
    const formattedEndDate = formatDatetimeLocalToBackend(endDateInput);

    if (!cleanTitle) {
      toast.error("Judul PO batch wajib diisi.");
      return;
    }
    if (!formattedEndDate) {
      toast.error("Tanggal tutup PO wajib diisi.");
      return;
    }

    setIsSaving(true);
    try {
      const res = editingBatch
        ? await updatePoBatchAction(editingBatch.id, {
            title: cleanTitle,
            description: description.trim(),
            end_date: formattedEndDate,
          })
        : await createPoBatchAction({
            title: cleanTitle,
            description: description.trim(),
            end_date: formattedEndDate,
          });

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan PO batch.");
        return;
      }

      clearPoBatchClientCache();
      toast.success(
        editingBatch
          ? "PO batch berhasil diperbarui."
          : "PO batch baru berhasil dibuat."
      );
      setIsModalOpen(false);
      await reloadList(statusFilter);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await deletePoBatchAction(deletingTarget.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus PO batch.");
        return;
      }
      clearPoBatchClientCache();
      toast.success(`PO batch "${deletingTarget.title}" berhasil dihapus.`);
      setDeletingTarget(null);
      await reloadList(statusFilter);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Jadwal PO Batch
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kelola jadwal tutup PO yang tampil di banner katalog, detail produk,
            dan drawer titipan. Jarak antar batch minimal 10 hari.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => reloadList(statusFilter)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah PO Batch</span>
          </button>
        </div>
      </div>

      {/* Preview Banner Publik */}
      {nextActiveBatch && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Preview Banner Publik (Batch Aktif Terdekat)
          </p>
          <PoBatchBanner variant="banner" batch={nextActiveBatch} />
        </div>
      )}

      {/* Filter Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { value: "" as StatusFilter, label: "Semua" },
            { value: "active" as StatusFilter, label: "Aktif" },
            { value: "past" as StatusFilter, label: "Selesai" },
          ].map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => handleFilterChange(tab.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.value
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Total:</span>
          {isLoading ? (
            <Skeleton className="h-4 w-8 rounded-md" />
          ) : (
            <strong className="text-slate-800 dark:text-slate-200">
              {total}
            </strong>
          )}
          <span>batch</span>
        </span>
      </div>

      {/* Error State */}
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Tabel Daftar PO Batch */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {!isLoading && items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
              <CalendarClock className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Belum ada jadwal PO batch
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
              Tambahkan jadwal tutup PO pertama agar banner countdown otomatis
              tampil di halaman katalog publik.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Judul Batch</th>
                  <th className="px-5 py-3">Deskripsi Banner</th>
                  <th className="px-5 py-3">Tanggal Tutup (WIB)</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody
                className="divide-y divide-slate-100 dark:divide-slate-800"
                aria-busy={isLoading}
              >
                {isLoading
                  ? Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={`skeleton-${idx}`}>
                        <td className="px-5 py-3.5">
                          <Skeleton className="h-4 w-28" />
                        </td>
                        <td className="px-5 py-3.5">
                          <Skeleton className="h-4 w-52 opacity-80" />
                        </td>
                        <td className="px-5 py-3.5">
                          <Skeleton className="h-4 w-36" />
                        </td>
                        <td className="px-5 py-3.5">
                          <Skeleton className="h-5 w-16 rounded-full" />
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end gap-1.5">
                            <Skeleton className="h-7 w-16 rounded-lg" />
                            <Skeleton className="h-7 w-14 rounded-lg" />
                            <Skeleton className="h-7 w-16 rounded-lg" />
                          </div>
                        </td>
                      </tr>
                    ))
                  : items.map((batch) => {
                  const phase = getPoBatchPhase(batch);
                  return (
                    <tr
                      key={batch.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                        {batch.title}
                      </td>
                      <td className="max-w-xs px-5 py-3.5 text-slate-600 dark:text-slate-300">
                        <p className="line-clamp-2">
                          {batch.description?.trim() || "-"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-slate-700 dark:text-slate-200">
                        {formatDateWIB(batch.end_date)}
                      </td>
                      <td className="px-5 py-3.5">
                        {phase === "closed" ? (
                          <Badge variant="neutral">Selesai</Badge>
                        ) : phase === "closing_soon" ? (
                          <Badge variant="warning">Segera Tutup</Badge>
                        ) : (
                          <Badge variant="success">Aktif</Badge>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => loadBatchOrders(batch, 1)}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                          >
                            <ClipboardList className="h-3 w-3" />
                            <span>Order</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(batch)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(batch)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit PO Batch */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingBatch ? "Edit PO Batch" : "Tambah PO Batch Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="po-batch-title"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Judul Batch <span className="text-red-500">*</span>
                </label>
                <input
                  id="po-batch-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: PO Batch #14"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="po-batch-end-date"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Tanggal &amp; Jam Tutup (WIB){" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  id="po-batch-end-date"
                  type="datetime-local"
                  required
                  value={endDateInput}
                  onChange={(e) => setEndDateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Jarak antar batch minimal 10 hari dan tidak boleh mundur dari
                  batch sebelumnya.
                </p>
              </div>

              <div>
                <label
                  htmlFor="po-batch-description"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Deskripsi / Info Estimasi Tiba (Opsional)
                </label>
                <textarea
                  id="po-batch-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Estimasi tiba di Indonesia 20–23 Des. Pesan via WA sebelum kloter tutup."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingBatch ? "Simpan Perubahan" : "Simpan Batch"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Daftar Order per Batch */}
      {viewingOrdersBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Order di {viewingOrdersBatch.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Tutup PO: {formatDateWIB(viewingOrdersBatch.end_date)}
                  {batchOrders ? ` • Total ${batchOrders.total} order` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingOrdersBatch(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {isLoadingBatchOrders ? (
                <div
                  aria-busy="true"
                  className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Kode</th>
                        <th className="px-4 py-2.5">Customer</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                        <th className="px-4 py-2.5 text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <tr key={`modal-skeleton-${idx}`}>
                          <td className="px-4 py-3">
                            <Skeleton className="h-4 w-32" />
                          </td>
                          <td className="space-y-1.5 px-4 py-3">
                            <Skeleton className="h-4 w-28" />
                            <Skeleton className="h-3 w-20 opacity-75" />
                          </td>
                          <td className="px-4 py-3">
                            <Skeleton className="h-5 w-20 rounded-full" />
                          </td>
                          <td className="px-4 py-3">
                            <Skeleton className="ml-auto h-4 w-24" />
                          </td>
                          <td className="px-4 py-3">
                            <Skeleton className="ml-auto h-7 w-16 rounded-lg" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : batchOrdersError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{batchOrdersError}</span>
                </div>
              ) : !batchOrders || batchOrders.items.length === 0 ? (
                <div className="py-12 text-center">
                  <ClipboardList className="mx-auto mb-2.5 h-8 w-8 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Belum ada order pada batch ini
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Order yang dibuat atau diedit dengan batch ini akan muncul di
                    sini.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Kode</th>
                        <th className="px-4 py-2.5">Customer</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                        <th className="px-4 py-2.5 text-right">Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {batchOrders.items.map((ord) => (
                        <tr
                          key={ord.id}
                          className={ord.is_voided ? "opacity-60" : ""}
                        >
                          <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                            <div className="flex items-center gap-1.5">
                              <span>{ord.code}</span>
                              {ord.is_voided && (
                                <Badge
                                  variant="danger"
                                  className="font-sans text-[10px] font-bold"
                                >
                                  VOID
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {ord.customer_name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {ord.customer_phone}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="neutral">
                              {ord.current_status_name ||
                                ord.status_name ||
                                ord.current_status_code ||
                                ord.status_code ||
                                "-"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                            {formatIDR(Number(ord.total_amount) || 0)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/admin/orders/${ord.id}`}
                              onClick={() => setViewingOrdersBatch(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <span>Buka</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {batchOrders && batchOrders.total > batchOrders.per_page && (
              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-xs dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Halaman {batchOrders.page} dari{" "}
                  {Math.max(
                    1,
                    Math.ceil(batchOrders.total / batchOrders.per_page)
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoadingBatchOrders || batchOrders.page <= 1}
                    onClick={() =>
                      loadBatchOrders(viewingOrdersBatch, batchOrders.page - 1)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      isLoadingBatchOrders ||
                      batchOrders.page * batchOrders.per_page >=
                        batchOrders.total
                    }
                    onClick={() =>
                      loadBatchOrders(viewingOrdersBatch, batchOrders.page + 1)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deletingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus PO Batch?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Anda yakin ingin menghapus jadwal{" "}
              <strong className="text-slate-900 dark:text-white">
                {deletingTarget.title}
              </strong>
              ? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
