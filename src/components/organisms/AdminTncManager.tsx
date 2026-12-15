"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createTncItemAction,
  createTncTypeAction,
  deleteTncItemAction,
  deleteTncTypeAction,
  getAdminTncTypeDetailAction,
  listAdminTncAuditAction,
  updateTncItemAction,
  updateTncTypeAction,
} from "@/app/actions/tnc";
import { normalizeTncCode } from "@/lib/tnc-utils";
import { formatDateWIB, cn } from "@/lib/utils";
import { TncAuditEntry, TncItem, TncType } from "@/types/database";

interface AdminTncManagerProps {
  initialTypes: TncType[];
  initialError?: string | null;
}

type ActiveTab = "manage" | "audit";
type AuditTargetFilter = "" | "type" | "item";

function formatAuditDetail(entry: TncAuditEntry): string {
  if (entry.summary) return entry.summary;
  if (entry.detail && typeof entry.detail === "string") return entry.detail;
  if (entry.after && typeof entry.after === "object") {
    try {
      return JSON.stringify(entry.after);
    } catch {
      return "";
    }
  }
  return "";
}

export default function AdminTncManager({
  initialTypes,
  initialError,
}: AdminTncManagerProps) {
  const router = useRouter();

  const [types, setTypes] = useState<TncType[]>(initialTypes);
  useEffect(() => {
    setTypes(initialTypes);
  }, [initialTypes]);

  const [selectedTypeId, setSelectedTypeId] = useState<string>(
    initialTypes[0]?.id ?? ""
  );

  useEffect(() => {
    if (types.length === 0) {
      setSelectedTypeId("");
      return;
    }
    if (!selectedTypeId || !types.some((t) => t.id === selectedTypeId)) {
      setSelectedTypeId(types[0].id);
    }
  }, [types, selectedTypeId]);

  const selectedType = useMemo(
    () => types.find((t) => t.id === selectedTypeId) ?? null,
    [types, selectedTypeId]
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>("manage");

  // Type create/edit modal state
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<TncType | null>(null);
  const [typeCode, setTypeCode] = useState("");
  const [typeName, setTypeName] = useState("");
  const [typeDesc, setTypeDesc] = useState("");
  const [typeSortOrder, setTypeSortOrder] = useState("");
  const [typeSaving, setTypeSaving] = useState(false);
  const [typeFormError, setTypeFormError] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<TncType | null>(null);
  const [typeDeleting, setTypeDeleting] = useState(false);

  // Item create/edit modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TncItem | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemBody, setItemBody] = useState("");
  const [itemSortOrder, setItemSortOrder] = useState("");
  const [itemEnabled, setItemEnabled] = useState(true);
  const [itemSaving, setItemSaving] = useState(false);
  const [itemFormError, setItemFormError] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<TncItem | null>(null);

  // Audit tab state
  const [auditTarget, setAuditTarget] = useState<AuditTargetFilter>("");
  const [auditPage, setAuditPage] = useState(1);
  const [auditItems, setAuditItems] = useState<TncAuditEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const auditPerPage = 20;

  const refreshTypeDetail = useCallback(async (typeId: string) => {
    if (!typeId) return;
    const res = await getAdminTncTypeDetailAction(typeId);
    if (res.success && res.data) {
      const updated = res.data;
      setTypes((prev) => prev.map((t) => (t.id === typeId ? updated : t)));
    }
  }, []);

  const loadAudit = useCallback(
    async (target: AuditTargetFilter, page: number) => {
      setAuditLoading(true);
      setAuditError(null);
      try {
        const res = await listAdminTncAuditAction({
          target,
          page,
          per_page: auditPerPage,
        });
        if (!res.success || !res.data) {
          setAuditError(res.error || "Gagal memuat riwayat audit TnC.");
          return;
        }
        setAuditItems(res.data.items);
        setAuditTotal(res.data.total);
      } catch {
        setAuditError("Gagal terhubung ke server.");
      } finally {
        setAuditLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeTab === "audit") {
      void loadAudit(auditTarget, auditPage);
    }
  }, [activeTab, auditTarget, auditPage, loadAudit]);

  const openCreateTypeModal = () => {
    setEditingType(null);
    setTypeCode("");
    setTypeName("");
    setTypeDesc("");
    setTypeSortOrder("");
    setTypeFormError(null);
    setTypeModalOpen(true);
  };

  const openEditTypeModal = (t: TncType) => {
    setEditingType(t);
    setTypeCode(t.code);
    setTypeName(t.name);
    setTypeDesc(t.description ?? "");
    setTypeSortOrder(String(t.sort_order ?? 0));
    setTypeFormError(null);
    setTypeModalOpen(true);
  };

  const handleTypeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeSaving) return;
    setTypeFormError(null);

    const parsedOrder =
      typeSortOrder.trim() === "" ? undefined : Number(typeSortOrder);
    if (
      parsedOrder !== undefined &&
      (!Number.isFinite(parsedOrder) || parsedOrder < 0)
    ) {
      setTypeFormError("Urutan (sort order) harus berupa angka >= 0.");
      return;
    }

    setTypeSaving(true);
    try {
      const payload = {
        code: typeCode,
        name: typeName,
        description: typeDesc,
        sort_order: parsedOrder,
      };
      const res = editingType
        ? await updateTncTypeAction(editingType.id, payload)
        : await createTncTypeAction(payload);

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan tipe TnC.";
        setTypeFormError(msg);
        toast.error(msg);
        return;
      }

      setTypeModalOpen(false);
      toast.success(
        editingType
          ? "Tipe TnC berhasil diperbarui."
          : "Tipe TnC baru berhasil ditambahkan."
      );
      if (editingType) {
        void refreshTypeDetail(editingType.id);
      }
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setTypeFormError(msg);
      toast.error(msg);
    } finally {
      setTypeSaving(false);
    }
  };

  const handleDeleteType = async () => {
    if (!deletingType || typeDeleting) return;
    setTypeDeleting(true);
    try {
      const res = await deleteTncTypeAction(deletingType.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus tipe TnC.");
        return;
      }
      setDeletingType(null);
      toast.success("Tipe TnC berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setTypeDeleting(false);
    }
  };

  const openCreateItemModal = () => {
    if (!selectedType) return;
    setEditingItem(null);
    setItemTitle("");
    setItemBody("");
    setItemSortOrder("");
    setItemEnabled(true);
    setItemFormError(null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: TncItem) => {
    setEditingItem(item);
    setItemTitle(item.title);
    setItemBody(item.body);
    setItemSortOrder(String(item.sort_order ?? 0));
    setItemEnabled(item.enabled);
    setItemFormError(null);
    setItemModalOpen(true);
  };

  const handleItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemSaving || !selectedType) return;
    setItemFormError(null);

    const parsedOrder =
      itemSortOrder.trim() === "" ? undefined : Number(itemSortOrder);
    if (
      parsedOrder !== undefined &&
      (!Number.isFinite(parsedOrder) || parsedOrder < 0)
    ) {
      setItemFormError("Urutan (sort order) harus berupa angka >= 0.");
      return;
    }

    setItemSaving(true);
    try {
      const payload = {
        title: itemTitle,
        body: itemBody,
        sort_order: parsedOrder,
        enabled: itemEnabled,
      };
      const res = editingItem
        ? await updateTncItemAction(editingItem.id, payload)
        : await createTncItemAction(selectedType.id, payload);

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan item TnC.";
        setItemFormError(msg);
        toast.error(msg);
        return;
      }

      setItemModalOpen(false);
      toast.success(
        editingItem
          ? "Item TnC berhasil diperbarui."
          : "Item TnC baru berhasil ditambahkan."
      );
      void refreshTypeDetail(selectedType.id);
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setItemFormError(msg);
      toast.error(msg);
    } finally {
      setItemSaving(false);
    }
  };

  const handleToggleItemEnabled = async (item: TncItem) => {
    if (busyItemId) return;
    setBusyItemId(item.id);
    try {
      const res = await updateTncItemAction(item.id, { enabled: !item.enabled });
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah status item TnC.");
        return;
      }
      setTypes((prev) =>
        prev.map((t) =>
          t.id === selectedTypeId
            ? {
                ...t,
                items: t.items.map((it) =>
                  it.id === item.id ? { ...it, enabled: !item.enabled } : it
                ),
              }
            : t
        )
      );
      toast.success(
        !item.enabled ? "Item TnC diaktifkan." : "Item TnC dinonaktifkan."
      );
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteItem = async () => {
    if (!deletingItem || busyItemId) return;
    setBusyItemId(deletingItem.id);
    try {
      const res = await deleteTncItemAction(deletingItem.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus item TnC.");
        return;
      }
      setDeletingItem(null);
      toast.success("Item TnC berhasil dihapus.");
      if (selectedTypeId) {
        void refreshTypeDetail(selectedTypeId);
      }
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setBusyItemId(null);
    }
  };

  const totalAuditPages = Math.max(1, Math.ceil(auditTotal / auditPerPage));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-slate-700 dark:text-slate-200" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Syarat &amp; Ketentuan (TnC)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kelola kategori kebijakan (refund, pengiriman, dll.) dan butir
            ketentuan yang tampil pada halaman publik{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">
              /tnc
            </code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tnc"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>Lihat Halaman Publik</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={openCreateTypeModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Tipe TnC</span>
          </button>
        </div>
      </div>

      {initialError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{initialError}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("manage")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition",
            activeTab === "manage"
              ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Kelola Tipe &amp; Item ({types.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition",
            activeTab === "audit"
              ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          )}
        >
          <History className="h-3.5 w-3.5" />
          <span>Riwayat Audit</span>
        </button>
      </div>

      {activeTab === "manage" ? (
        types.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <FileText className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Belum ada tipe Syarat &amp; Ketentuan
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Buat tipe terlebih dahulu (mis. Kebijakan Refund atau Kebijakan
              Pengiriman).
            </p>
            <button
              type="button"
              onClick={openCreateTypeModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Tipe Pertama</span>
            </button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Sidebar Tipe TnC */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Tipe TnC ({types.length})
                </h2>
              </div>

              <div className="space-y-2">
                {types.map((t) => {
                  const isActive = t.id === selectedTypeId;
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "rounded-xl border p-3 transition",
                        isActive
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-slate-800"
                          : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTypeId(t.id);
                            void refreshTypeDetail(t.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                isActive
                                  ? "bg-white/15 text-white"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              )}
                            >
                              #{t.sort_order}
                            </span>
                            <span className="truncate text-sm font-bold">
                              {t.name}
                            </span>
                          </div>
                          <div
                            className={cn(
                              "mt-1 truncate font-mono text-[11px]",
                              isActive ? "text-slate-300" : "text-slate-500"
                            )}
                          >
                            {t.code} · {t.items.length} item
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTypeModal(t)}
                            title="Edit Tipe"
                            className={cn(
                              "rounded-lg p-1.5 transition",
                              isActive
                                ? "text-slate-200 hover:bg-white/15"
                                : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            )}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingType(t)}
                            title="Hapus Tipe"
                            className={cn(
                              "rounded-lg p-1.5 transition",
                              isActive
                                ? "text-rose-300 hover:bg-white/15"
                                : "text-rose-600 hover:bg-rose-50"
                            )}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Daftar Item untuk Tipe Terpilih */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
              {selectedType ? (
                <>
                  <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          {selectedType.name}
                        </h2>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {selectedType.code}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {selectedType.description ||
                          `${selectedType.items.length} item pada tipe ini`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={openCreateItemModal}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Item</span>
                    </button>
                  </div>

                  {selectedType.items.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500">
                      Belum ada butir ketentuan pada tipe{" "}
                      <b>{selectedType.name}</b>. Klik <b>Tambah Item</b> untuk
                      menambahkan.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedType.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                #{item.sort_order}
                              </span>
                              <button
                                type="button"
                                disabled={busyItemId === item.id}
                                onClick={() => handleToggleItemEnabled(item)}
                                className={cn(
                                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition",
                                  item.enabled
                                    ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                )}
                              >
                                {item.enabled ? "Aktif" : "Nonaktif"}
                              </button>
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {item.title}
                              </h3>
                            </div>
                            {item.body && (
                              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                {item.body}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                            <button
                              type="button"
                              onClick={() => openEditItemModal(item)}
                              title="Edit Item"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingItem(item)}
                              title="Hapus Item"
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        )
      ) : (
        /* Audit Log Tab */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Riwayat Audit TnC
              </h2>
              <p className="text-[11px] text-slate-500">
                Catatan perubahan tipe &amp; item TnC (terbaru lebih dulu)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={auditTarget}
                onChange={(e) => {
                  setAuditTarget(e.target.value as AuditTargetFilter);
                  setAuditPage(1);
                }}
                aria-label="Filter target audit TnC"
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="">Semua Target</option>
                <option value="type">Tipe (Type)</option>
                <option value="item">Item</option>
              </select>
            </div>
          </div>

          {auditError && (
            <div className="m-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{auditError}</span>
            </div>
          )}

          {auditLoading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Memuat riwayat audit...</span>
            </div>
          ) : auditItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada riwayat audit yang tercatat.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditItems.map((entry, idx) => {
                const detailText = formatAuditDetail(entry);
                const targetLabel = entry.target_type || entry.target || "tnc";
                return (
                  <div
                    key={entry.id || `audit-${idx}`}
                    className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {targetLabel}
                        </span>
                        {entry.action && (
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                            {entry.action}
                          </span>
                        )}
                        {(entry.actor_name || entry.actor_email) && (
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            oleh {entry.actor_name || entry.actor_email}
                          </span>
                        )}
                      </div>
                      {detailText && (
                        <p className="break-words text-xs text-slate-600 dark:text-slate-400">
                          {detailText}
                        </p>
                      )}
                    </div>

                    {entry.created_at && (
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatDateWIB(entry.created_at)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {auditTotal > auditPerPage && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <span>
                Halaman {auditPage} dari {totalAuditPages} ({auditTotal} entri)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={auditPage <= 1 || auditLoading}
                  onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={auditPage >= totalAuditPages || auditLoading}
                  onClick={() =>
                    setAuditPage((p) => Math.min(totalAuditPages, p + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah/Edit Tipe TnC */}
      {typeModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {editingType ? "Edit Tipe TnC" : "Tambah Tipe TnC"}
              </h2>
              <button
                type="button"
                onClick={() => setTypeModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleTypeSubmit} className="mt-4 space-y-4">
              {typeFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {typeFormError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kode (slug)
                </label>
                <input
                  type="text"
                  value={typeCode}
                  onChange={(e) => setTypeCode(normalizeTncCode(e.target.value))}
                  placeholder="mis. refund-policy"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Tipe
                </label>
                <input
                  type="text"
                  value={typeName}
                  onChange={(e) => setTypeName(e.target.value)}
                  placeholder="mis. Kebijakan Refund"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Deskripsi (opsional)
                </label>
                <textarea
                  value={typeDesc}
                  onChange={(e) => setTypeDesc(e.target.value)}
                  rows={2}
                  placeholder="Ringkasan singkat kebijakan ini"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Urutan Tampil (opsional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={typeSortOrder}
                  onChange={(e) => setTypeSortOrder(e.target.value)}
                  placeholder="Kosongkan untuk urutan otomatis"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTypeModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={typeSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {typeSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingType ? "Simpan Perubahan" : "Buat Tipe"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Item TnC */}
      {itemModalOpen && selectedType && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingItem ? "Edit Item TnC" : "Tambah Item TnC"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Tipe: <b>{selectedType.name}</b>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleItemSubmit} className="mt-4 space-y-4">
              {itemFormError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {itemFormError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Judul Poin
                </label>
                <input
                  type="text"
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder="mis. Maksimal 7 hari"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Isi Ketentuan
                </label>
                <textarea
                  value={itemBody}
                  onChange={(e) => setItemBody(e.target.value)}
                  rows={4}
                  placeholder="Jelaskan detail syarat atau ketentuan..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Urutan Tampil (opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={itemSortOrder}
                    onChange={(e) => setItemSortOrder(e.target.value)}
                    placeholder="Otomatis"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={itemEnabled}
                    onChange={(e) => setItemEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  <span>Tampilkan di publik (enabled)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={itemSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {itemSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingItem ? "Simpan Perubahan" : "Tambah Item"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Tipe */}
      {deletingType && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus Tipe TnC?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              Yakin ingin menghapus tipe{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {deletingType.name}
              </span>
              ? (Tipe yang masih memiliki item tidak dapat dihapus.)
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingType(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={typeDeleting}
                onClick={handleDeleteType}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {typeDeleting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Item */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus Item TnC?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              Yakin ingin menghapus poin{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                &ldquo;{deletingItem.title}&rdquo;
              </span>
              ?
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
                disabled={busyItemId === deletingItem.id}
                onClick={handleDeleteItem}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyItemId === deletingItem.id && (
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
