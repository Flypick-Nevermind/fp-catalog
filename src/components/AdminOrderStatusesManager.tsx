"use client";

import React, { useState, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Info,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderStatusItem,
  createOrderStatusAction,
  listOrderStatusesAction,
  renameOrderStatusAction,
  reorderOrderStatusesAction,
  setDefaultOrderStatusAction,
} from "@/app/actions/order-statuses";

interface AdminOrderStatusesManagerProps {
  initialStatuses: OrderStatusItem[];
  initialError?: string | null;
}

export default function AdminOrderStatusesManager({
  initialStatuses,
  initialError = null,
}: AdminOrderStatusesManagerProps) {
  const [statuses, setStatuses] = useState<OrderStatusItem[]>(initialStatuses);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form tambah status baru
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // Inline rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  // Drag & drop + reorder state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const reorderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    const res = await listOrderStatusesAction();
    setIsRefreshing(false);
    if (res.success && res.data) {
      setStatuses(res.data);
    } else {
      toast.error(res.error || "Gagal memuat ulang daftar status.");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCode.trim().toLowerCase();
    const name = newName.trim();

    if (!code || !name) {
      toast.error("Code dan nama status wajib diisi.");
      return;
    }

    setIsCreating(true);
    const res = await createOrderStatusAction({ code, name });
    setIsCreating(false);

    if (!res.success) {
      toast.error(res.error || "Gagal menambahkan status.");
      return;
    }

    toast.success(`Status "${name}" berhasil ditambahkan.`);
    setNewCode("");
    setNewName("");
    await handleRefresh();
  };

  const startEditing = (item: OrderStatusItem) => {
    setEditingId(item.id);
    setEditingName(item.name);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingName("");
  };

  const handleSaveRename = async (item: OrderStatusItem) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      toast.error("Nama status tidak boleh kosong.");
      return;
    }
    if (trimmed === item.name) {
      cancelEditing();
      return;
    }

    setIsRenaming(true);
    const res = await renameOrderStatusAction(item.id, trimmed);
    setIsRenaming(false);

    if (!res.success) {
      toast.error(res.error || "Gagal mengubah nama status.");
      return;
    }

    setStatuses((prev) =>
      prev.map((s) => (s.id === item.id ? { ...s, name: trimmed } : s))
    );
    toast.success(`Label status diubah menjadi "${trimmed}".`);
    cancelEditing();
  };

  const persistReorder = (nextList: OrderStatusItem[], prevList: OrderStatusItem[]) => {
    if (reorderTimerRef.current) {
      clearTimeout(reorderTimerRef.current);
    }

    reorderTimerRef.current = setTimeout(async () => {
      setIsReordering(true);
      const res = await reorderOrderStatusesAction(nextList.map((s) => s.id));
      setIsReordering(false);

      if (!res.success) {
        setStatuses(prevList);
        toast.error(res.error || "Gagal menyimpan urutan status.");
        return;
      }

      toast.success("Urutan status berhasil disimpan.");
    }, 300);
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= statuses.length ||
      toIndex >= statuses.length
    ) {
      return;
    }

    const prevList = [...statuses];
    const nextList = [...statuses];
    const [moved] = nextList.splice(fromIndex, 1);
    nextList.splice(toIndex, 0, moved);

    setStatuses(nextList);
    persistReorder(nextList, prevList);
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== dropIndex) {
      moveItem(draggedIndex, dropIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleSetDefault = async (item: OrderStatusItem) => {
    if (item.is_default || settingDefaultId) return;
    setSettingDefaultId(item.id);
    const res = await setDefaultOrderStatusAction(item.id);
    setSettingDefaultId(null);

    if (!res.success) {
      toast.error(res.error || "Gagal menetapkan status default.");
      return;
    }

    setStatuses((prev) =>
      prev.map((s) => ({ ...s, is_default: s.id === item.id }))
    );
    toast.success(`"${item.name}" ditetapkan sebagai status default awal.`);
  };

  return (
    <div className="space-y-6">
      {/* Info Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            Pool Status Order (Single List)
          </p>
          <p>
            Urutan status di bawah mengatur tampilan dropdown status pada Order
            Management (drag &amp; drop atau tombol panah untuk mengurutkan).
            Mengubah label (rename) akan memperbarui nama status aktif pada
            order, sedangkan riwayat tracking tetap menyimpan snapshot nama lama.
          </p>
        </div>
      </div>

      {initialError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {initialError}
        </div>
      )}

      {/* Form Tambah Status Baru */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
          Tambah Status Baru
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label
              htmlFor="status-code"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Code Status
            </label>
            <input
              id="status-code"
              type="text"
              maxLength={40}
              value={newCode}
              onChange={(e) =>
                setNewCode(
                  e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "")
                )
              }
              placeholder="mis. dp_paid"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Unik, maks 40 karakter (a-z, 0-9, _, -)
            </p>
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="status-name"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Nama Label Status
            </label>
            <input
              id="status-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="mis. DP Terbayar"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-start sm:col-span-3 sm:pt-5">
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
            >
              {isCreating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Tambah Status</span>
            </button>
          </div>
        </div>
      </form>

      {/* Daftar Status (Drag & Drop Reorder + Inline Rename) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Daftar Status ({statuses.length})
            </h2>
            {isReordering && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                Menyimpan urutan...
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {isRefreshing ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800" aria-busy="true">
            {Array.from({ length: 5 }).map((_, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
              >
                <div className="flex flex-1 items-center gap-3">
                  <div className="h-4 w-4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-6 w-6 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                  <div className="h-4 w-36 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-5 w-20 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                  <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                  <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                </div>
              </li>
            ))}
          </ul>
        ) : statuses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada status order. Tambahkan status pertama di form atas.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {statuses.map((item, idx) => {
              const isEditing = editingId === item.id;
              const isDragged = draggedIndex === idx;
              const isDragTarget = dragOverIndex === idx && draggedIndex !== idx;

              return (
                <li
                  key={item.id}
                  draggable={!isEditing}
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={(e) => handleDragOver(e, idx)}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition sm:px-5 ${
                    isDragged ? "opacity-40" : ""
                  } ${
                    isDragTarget
                      ? "bg-slate-100 dark:bg-slate-800/80"
                      : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      title="Seret untuk mengurutkan"
                      className={`shrink-0 text-slate-400 ${
                        isEditing ? "cursor-default opacity-30" : "cursor-grab active:cursor-grabbing"
                      }`}
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>

                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveRename(item);
                              } else if (e.key === "Escape") {
                                cancelEditing();
                              }
                            }}
                            className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            disabled={isRenaming}
                            onClick={() => handleSaveRename(item)}
                            title="Simpan"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                          >
                            {isRenaming ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isRenaming}
                            onClick={cancelEditing}
                            title="Batal"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.code}
                          </span>
                          {item.is_default && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800">
                              Default Awal
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1">
                      {!item.is_default && (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(item)}
                          disabled={settingDefaultId === item.id || isReordering}
                          title="Jadikan status default awal"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                        >
                          {settingDefaultId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Star className="h-3.5 w-3.5" />
                          )}
                          <span>Jadikan Default</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx - 1)}
                        disabled={idx === 0 || isReordering}
                        title="Naikkan urutan"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, idx + 1)}
                        disabled={idx === statuses.length - 1 || isReordering}
                        title="Turunkan urutan"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        title="Rename label status"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Rename</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
