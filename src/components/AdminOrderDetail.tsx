"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  User,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderExternalOut,
  OrderItemOut,
  OrderOut,
  addOrderExternalAction,
  addOrderItemAction,
  changeOrderStatusAction,
  getOrderDetailAction,
  reverseOrderExternalAction,
  reverseOrderItemAction,
  updateOrderInfoAction,
  voidOrderAction,
} from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import { formatIDR } from "@/lib/utils";

interface AdminOrderDetailProps {
  order: OrderOut;
  statuses: OrderStatusItem[];
  isSuperAdmin: boolean;
}

function formatDate(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export default function AdminOrderDetail({
  order: initialOrder,
  statuses,
  isSuperAdmin,
}: AdminOrderDetailProps) {
  const [order, setOrder] = useState<OrderOut>(initialOrder);
  const [isReloading, setIsReloading] = useState(false);

  // Edit non-keuangan
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState(order.customer_name);
  const [editCustomerPhone, setEditCustomerPhone] = useState(order.customer_phone);
  const [editNotes, setEditNotes] = useState(order.notes || "");
  const [isSavingInfo, setIsSavingInfo] = useState(false);

  // Ubah status
  const currentCode =
    order.status_code || order.current_status || order.status || "";
  const [selectedStatus, setSelectedStatus] = useState(currentCode);
  const [statusNote, setStatusNote] = useState("");
  const [isChangingStatus, setIsChangingStatus] = useState(false);

  // Void
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [isVoiding, setIsVoiding] = useState(false);

  // Tambah Item
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("0");
  const [itemLink, setItemLink] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [isAddingItem, setIsAddingItem] = useState(false);

  // Reversal Item
  const [reversingItem, setReversingItem] = useState<OrderItemOut | null>(null);
  const [reverseQty, setReverseQty] = useState("");
  const [isReversingItem, setIsReversingItem] = useState(false);

  // Tambah External
  const [showAddExt, setShowAddExt] = useState(false);
  const [extDesc, setExtDesc] = useState("");
  const [extPrice, setExtPrice] = useState("0");
  const [isAddingExt, setIsAddingExt] = useState(false);

  // Reversal External
  const [reversingExt, setReversingExt] = useState<OrderExternalOut | null>(
    null
  );
  const [reverseExtPrice, setReverseExtPrice] = useState("");
  const [isReversingExt, setIsReversingExt] = useState(false);

  const items = useMemo(() => order.items || [], [order.items]);
  const externals = useMemo(
    () => order.external_costs || [],
    [order.external_costs]
  );
  const events = useMemo(
    () => order.status_events || [],
    [order.status_events]
  );

  // Hitung sisa qty per item positif (qty asal + total reversal yg menunjuk ke item tsb)
  const itemRemainingMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      if (it.line_type !== "reversal" && it.qty > 0) {
        map.set(it.id, (map.get(it.id) ?? 0) + it.qty);
      } else if (it.reverses_item_id) {
        map.set(
          it.reverses_item_id,
          (map.get(it.reverses_item_id) ?? 0) + it.qty
        );
      }
    }
    return map;
  }, [items]);

  // Hitung sisa nominal per biaya external positif
  const extRemainingMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of externals) {
      if (ex.line_type !== "reversal" && ex.price > 0) {
        map.set(ex.id, (map.get(ex.id) ?? 0) + ex.price);
      } else if (ex.reverses_line_id) {
        map.set(
          ex.reverses_line_id,
          (map.get(ex.reverses_line_id) ?? 0) + ex.price
        );
      }
    }
    return map;
  }, [externals]);

  const reloadDetail = async () => {
    setIsReloading(true);
    try {
      const fresh = await getOrderDetailAction(order.id);
      if (fresh.success && fresh.data) {
        setOrder(fresh.data);
        const nextCode =
          fresh.data.status_code ||
          fresh.data.current_status ||
          fresh.data.status ||
          "";
        if (nextCode) setSelectedStatus(nextCode);
      } else {
        toast.error(fresh.error || "Gagal memuat ulang detail order.");
      }
    } finally {
      setIsReloading(false);
    }
  };

  const resolveStatusLabel = () => {
    if (order.status_name) return order.status_name;
    const code = order.status_code || order.current_status || order.status;
    if (!code) return "-";
    const found = statuses.find((s) => s.code === code || s.id === code);
    return found ? found.name : code;
  };

  const itemsTotal = items.reduce(
    (sum, item) => sum + (item.subtotal ?? item.qty * item.unit_price),
    0
  );
  const externalsTotal = externals.reduce((sum, ext) => sum + ext.price, 0);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingInfo(true);
    const res = await updateOrderInfoAction(order.id, {
      customer_name: editCustomerName,
      customer_phone: editCustomerPhone,
      notes: editNotes,
    });
    setIsSavingInfo(false);

    if (!res.success) {
      toast.error(res.error || "Gagal menyimpan info order.");
      return;
    }

    toast.success("Informasi customer & catatan diperbarui.");
    setIsEditingInfo(false);
    await reloadDetail();
  };

  const handleChangeStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStatus) {
      toast.error("Pilih status terlebih dahulu.");
      return;
    }
    setIsChangingStatus(true);
    const res = await changeOrderStatusAction(order.id, {
      status: selectedStatus,
      note: statusNote,
    });
    setIsChangingStatus(false);

    if (!res.success) {
      toast.error(res.error || "Gagal mengubah status.");
      return;
    }

    toast.success("Status order berhasil diperbarui.");
    setStatusNote("");
    await reloadDetail();
  };

  const handleVoid = async () => {
    setIsVoiding(true);
    const res = await voidOrderAction(order.id);
    setIsVoiding(false);

    if (!res.success) {
      toast.error(res.error || "Gagal mem-void order.");
      return;
    }

    toast.success(`Order ${order.code} telah di-void.`);
    setConfirmVoid(false);
    await reloadDetail();
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAddingItem(true);
    const res = await addOrderItemAction(order.id, {
      name: itemName,
      qty: Number(itemQty),
      unit_price: Number(itemPrice),
      link: itemLink,
      line_notes: itemNotes,
    });
    setIsAddingItem(false);

    if (!res.success) {
      toast.error(res.error || "Gagal menambahkan item.");
      return;
    }

    toast.success("Item berhasil ditambahkan.");
    setItemName("");
    setItemQty("1");
    setItemPrice("0");
    setItemLink("");
    setItemNotes("");
    setShowAddItem(false);
    await reloadDetail();
  };

  const handleConfirmReverseItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingItem) return;

    const maxQty = itemRemainingMap.get(reversingItem.id) ?? 0;
    const qtyNum = Math.trunc(Number(reverseQty));
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > maxQty) {
      toast.error(`Qty reversal harus antara 1 dan ${maxQty}.`);
      return;
    }

    setIsReversingItem(true);
    const res = await reverseOrderItemAction(order.id, {
      reverses_item_id: reversingItem.id,
      qty: qtyNum,
    });
    setIsReversingItem(false);

    if (!res.success) {
      toast.error(res.error || "Gagal melakukan reversal item.");
      return;
    }

    toast.success(`Reversal ${qtyNum}x "${reversingItem.name}" berhasil dicatat.`);
    setReversingItem(null);
    setReverseQty("");
    await reloadDetail();
  };

  const handleAddExt = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAddingExt(true);
    const res = await addOrderExternalAction(order.id, {
      deskripsi: extDesc,
      price: Number(extPrice),
    });
    setIsAddingExt(false);

    if (!res.success) {
      toast.error(res.error || "Gagal menambahkan biaya external.");
      return;
    }

    toast.success("Biaya external berhasil ditambahkan.");
    setExtDesc("");
    setExtPrice("0");
    setShowAddExt(false);
    await reloadDetail();
  };

  const handleConfirmReverseExt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingExt) return;

    const maxPrice = extRemainingMap.get(reversingExt.id) ?? 0;
    const priceNum = Math.trunc(Number(reverseExtPrice));
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > maxPrice) {
      toast.error(`Nominal reversal harus antara 1 dan ${formatIDR(maxPrice)}.`);
      return;
    }

    setIsReversingExt(true);
    const res = await reverseOrderExternalAction(order.id, {
      reverses_line_id: reversingExt.id,
      price: priceNum,
    });
    setIsReversingExt(false);

    if (!res.success) {
      toast.error(res.error || "Gagal melakukan reversal biaya external.");
      return;
    }

    toast.success(`Reversal biaya "${reversingExt.deskripsi}" berhasil dicatat.`);
    setReversingExt(null);
    setReverseExtPrice("");
    await reloadDetail();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Order</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reloadDetail}
            disabled={isReloading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isReloading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          {isSuperAdmin && !order.is_voided && (
            <div>
              {confirmVoid ? (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs dark:border-red-900/50 dark:bg-red-950/30">
                  <span className="font-semibold text-red-700 dark:text-red-300">
                    Yakin void order ini?
                  </span>
                  <button
                    type="button"
                    disabled={isVoiding}
                    onClick={handleVoid}
                    className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {isVoiding ? "Memproses..." : "Ya, Void"}
                  </button>
                  <button
                    type="button"
                    disabled={isVoiding}
                    onClick={() => setConfirmVoid(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmVoid(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>Void Order</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {isReloading ? (
        <div className="space-y-6" aria-busy="true">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="h-6 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                <div className="h-3.5 w-64 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="h-7 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
              <div className="h-9 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-9 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-9 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <div className="h-5 w-36 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <div className="h-5 w-44 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-8 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      ) : (
        <>

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                {order.code}
              </h1>
              <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                {resolveStatusLabel()}
              </span>
              {order.is_voided && (
                <span className="rounded-full bg-red-100 px-3 py-0.5 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  VOIDED
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Dibuat: {formatDate(order.created_at)} • PIC:{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {order.pic_name || order.pic_email || "-"}
              </span>
            </p>
          </div>

          <div className="text-right">
            <p className="text-[11px] font-medium text-slate-500">Total Order</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">
              {formatIDR(order.total_amount ?? itemsTotal + externalsTotal)}
            </p>
          </div>
        </div>

        {/* Customer Info (Editable In-Place) */}
        {isEditingInfo ? (
          <form
            onSubmit={handleSaveInfo}
            className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-xs dark:border-slate-800"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                  Nama Customer
                </label>
                <input
                  type="text"
                  required
                  value={editCustomerName}
                  onChange={(e) => setEditCustomerName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                  Telepon / WhatsApp
                </label>
                <input
                  type="text"
                  required
                  value={editCustomerPhone}
                  onChange={(e) => setEditCustomerPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                  Catatan Order
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSavingInfo}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                {isSavingInfo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Simpan</span>
              </button>
              <button
                type="button"
                disabled={isSavingInfo}
                onClick={() => setIsEditingInfo(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex flex-col justify-between gap-4 border-t border-slate-100 pt-4 text-xs sm:flex-row sm:items-start dark:border-slate-800">
            <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] text-slate-500">Customer</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {order.customer_name}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Telepon / WhatsApp</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {order.customer_phone}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Catatan Order</p>
                <p className="text-slate-700 dark:text-slate-300">
                  {order.notes || "-"}
                </p>
              </div>
            </div>

            {!order.is_voided && (
              <button
                type="button"
                onClick={() => {
                  setEditCustomerName(order.customer_name);
                  setEditCustomerPhone(order.customer_phone);
                  setEditNotes(order.notes || "");
                  setIsEditingInfo(true);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Info</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ubah Status */}
      {!order.is_voided && statuses.length > 0 && (
        <form
          onSubmit={handleChangeStatus}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            Ubah Status Order
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                aria-label="Pilih status baru"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {statuses.map((s) => (
                  <option key={s.id} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-5">
              <input
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Catatan perpindahan status (opsional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={isChangingStatus}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                {isChangingStatus && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Update Status</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Items Table + Add + Reversal */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Line Item ({items.length})
          </h2>
          {!order.is_voided && (
            <button
              type="button"
              onClick={() => setShowAddItem((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Item</span>
            </button>
          )}
        </div>

        {showAddItem && !order.is_voided && (
          <form
            onSubmit={handleAddItem}
            className="border-b border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Nama item *"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  placeholder="Qty"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-5">
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="Harga satuan IDR"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="url"
                  value={itemLink}
                  onChange={(e) => setItemLink(e.target.value)}
                  placeholder="Link produk (opsional)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="Catatan item (opsional)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="submit"
                disabled={isAddingItem}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                {isAddingItem && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Simpan Item</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddItem(false)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {reversingItem && !order.is_voided && (
          <form
            onSubmit={handleConfirmReverseItem}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/70 px-5 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30"
          >
            <div>
              <span className="font-semibold text-amber-900 dark:text-amber-200">
                Reversal Item: {reversingItem.name}
              </span>
              <span className="ml-2 text-amber-700 dark:text-amber-300">
                (Maks: {itemRemainingMap.get(reversingItem.id) ?? 0} pcs)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={itemRemainingMap.get(reversingItem.id) ?? 1}
                step={1}
                required
                value={reverseQty}
                onChange={(e) => setReverseQty(e.target.value)}
                className="w-24 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs dark:border-amber-800 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={isReversingItem}
                className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isReversingItem ? "Memproses..." : "Kirim Reversal"}
              </button>
              <button
                type="button"
                onClick={() => setReversingItem(null)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Harga Satuan</th>
                <th className="px-4 py-2.5 text-right">Subtotal</th>
                {!order.is_voided && (
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={order.is_voided ? 4 : 5}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    Tidak ada data item.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isReversal =
                    item.line_type === "reversal" || item.qty < 0;
                  const sub = item.subtotal ?? item.qty * item.unit_price;
                  const remaining = itemRemainingMap.get(item.id) ?? 0;

                  return (
                    <tr
                      key={item.id}
                      className={
                        isReversal
                          ? "bg-amber-50/50 dark:bg-amber-950/20"
                          : undefined
                      }
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.name}
                          </span>
                          {isReversal && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                              REVERSAL
                            </span>
                          )}
                        </div>
                        {item.line_notes && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.line_notes}
                          </p>
                        )}
                        {item.link && (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <span>Link Referensi</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          isReversal ? "text-red-600 dark:text-red-400" : ""
                        }`}
                      >
                        {item.qty}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatIDR(item.unit_price)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold ${
                          sub < 0 ? "text-red-600 dark:text-red-400" : ""
                        }`}
                      >
                        {formatIDR(sub)}
                      </td>
                      {!order.is_voided && (
                        <td className="px-4 py-3 text-right">
                          {!isReversal && remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversingItem(item);
                                setReverseQty(String(remaining));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reversal</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* External Costs + Add + Reversal */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Biaya External ({externals.length})
          </h2>
          {!order.is_voided && (
            <button
              type="button"
              onClick={() => setShowAddExt((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Biaya</span>
            </button>
          )}
        </div>

        {showAddExt && !order.is_voided && (
          <form
            onSubmit={handleAddExt}
            className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40"
          >
            <input
              type="text"
              required
              value={extDesc}
              onChange={(e) => setExtDesc(e.target.value)}
              placeholder="Deskripsi biaya *"
              className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="number"
              min={0}
              step={1}
              required
              value={extPrice}
              onChange={(e) => setExtPrice(e.target.value)}
              placeholder="Nominal IDR"
              className="w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={isAddingExt}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isAddingExt && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddExt(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Batal
            </button>
          </form>
        )}

        {reversingExt && !order.is_voided && (
          <form
            onSubmit={handleConfirmReverseExt}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/70 px-5 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30"
          >
            <div>
              <span className="font-semibold text-amber-900 dark:text-amber-200">
                Reversal Biaya: {reversingExt.deskripsi}
              </span>
              <span className="ml-2 text-amber-700 dark:text-amber-300">
                (Maks: {formatIDR(extRemainingMap.get(reversingExt.id) ?? 0)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={extRemainingMap.get(reversingExt.id) ?? 1}
                step={1}
                required
                value={reverseExtPrice}
                onChange={(e) => setReverseExtPrice(e.target.value)}
                className="w-36 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs dark:border-amber-800 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={isReversingExt}
                className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {isReversingExt ? "Memproses..." : "Kirim Reversal"}
              </button>
              <button
                type="button"
                onClick={() => setReversingExt(null)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {externals.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-slate-500">
            Tidak ada biaya external.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {externals.map((ext) => {
              const isReversal =
                ext.line_type === "reversal" || ext.price < 0;
              const remaining = extRemainingMap.get(ext.id) ?? 0;

              return (
                <li
                  key={ext.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${
                    isReversal ? "bg-amber-50/50 dark:bg-amber-950/20" : ""
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {ext.deskripsi}
                    </span>
                    {isReversal && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                        REVERSAL
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-semibold ${
                        ext.price < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {formatIDR(ext.price)}
                    </span>
                    {!order.is_voided && !isReversal && remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setReversingExt(ext);
                          setReverseExtPrice(String(remaining));
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reversal</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Status Timeline */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-slate-100">
          Riwayat Status (Snapshot)
        </h2>
        {events.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada riwayat status.</p>
        ) : (
          <ol className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
            {events.map((ev) => (
              <li key={ev.id} className="relative text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {ev.status_name_snapshot ||
                    ev.status_name ||
                    ev.status_code ||
                    ev.status ||
                    "-"}
                </span>
                {ev.note && (
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {ev.note}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(ev.created_at)}
                  </span>
                  {(ev.actor_name || ev.actor_email) && (
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {ev.actor_name || ev.actor_email}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
        </>
      )}
    </div>
  );
}
