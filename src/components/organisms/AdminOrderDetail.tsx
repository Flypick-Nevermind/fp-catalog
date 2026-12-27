"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Link2,
  Loader2,
  MessageCircle,
  Pencil,
  Printer,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderOut,
  changeOrderStatusAction,
  getOrderDetailAction,
  updateOrderInfoAction,
  voidOrderAction,
} from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import OrderTimeline from "@/components/molecules/OrderTimeline";
import OrderInvoicePrintView from "@/components/molecules/OrderInvoicePrintView";
import OrderExternalSection from "@/components/organisms/OrderExternalSection";
import OrderItemsSection from "@/components/organisms/OrderItemsSection";
import OrderPaymentsSection from "@/components/organisms/OrderPaymentsSection";
import SendOrderWhatsAppModal from "@/components/molecules/SendOrderWhatsAppModal";
import {
  buildOrderWhatsAppSummary,
  resolveOrderStatusCode,
  resolveOrderStatusLabel,
} from "@/lib/order-utils";
import type {
  BankAccountItem,
  BankItem,
  OrderPaymentItem,
  OrderPaymentReversalItem,
  OrderPaymentTypeItem,
} from "@/lib/payment-utils";
import { buildTrackOrderUrl } from "@/lib/public-orders";
import { formatBatchEndDateID, type PoBatchOut } from "@/lib/po-batch";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminOrderDetailProps {
  order: OrderOut;
  statuses: OrderStatusItem[];
  poBatches?: PoBatchOut[];
  activeYuanRate?: number | null;
  isSuperAdmin: boolean;
  initialPayments?: OrderPaymentItem[];
  initialReversals?: OrderPaymentReversalItem[];
  paymentTypes?: OrderPaymentTypeItem[];
  bankAccounts?: BankAccountItem[];
  banks?: BankItem[];
  assignedPartner?: {
    partnerId: string;
    partnerName: string;
    title: string;
    batchId: string;
  } | null;
}

export default function AdminOrderDetail({
  order: initialOrder,
  statuses,
  poBatches = [],
  activeYuanRate = null,
  isSuperAdmin,
  initialPayments = [],
  initialReversals = [],
  paymentTypes = [],
  bankAccounts = [],
  banks = [],
  assignedPartner = null,
}: AdminOrderDetailProps) {
  const [order, setOrder] = useState<OrderOut>(initialOrder);
  const [isReloading, setIsReloading] = useState(false);
  const [copiedTrackLink, setCopiedTrackLink] = useState(false);
  const [copiedWaSummary, setCopiedWaSummary] = useState(false);
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);

  // Edit non-keuangan
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState(order.customer_name);
  const [editCustomerPhone, setEditCustomerPhone] = useState(order.customer_phone);
  const [editBatchId, setEditBatchId] = useState(order.batch_id || "");
  const [editNotes, setEditNotes] = useState(order.notes || "");
  const [isSavingInfo, setIsSavingInfo] = useState(false);

  // Ubah status
  const [selectedStatus, setSelectedStatus] = useState(() =>
    resolveOrderStatusCode(order, statuses)
  );
  const [statusNote, setStatusNote] = useState("");
  const [isChangingStatus, setIsChangingStatus] = useState(false);

  // Void
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [isVoiding, setIsVoiding] = useState(false);

  const items = useMemo(() => order.items || [], [order.items]);
  const externals = useMemo(
    () => order.external_costs || [],
    [order.external_costs]
  );
  const events = useMemo(
    () => order.status_events || [],
    [order.status_events]
  );

  const reloadDetail = async () => {
    setIsReloading(true);
    try {
      const fresh = await getOrderDetailAction(order.id);
      if (fresh.success && fresh.data) {
        setOrder(fresh.data);
        setSelectedStatus(resolveOrderStatusCode(fresh.data, statuses));
        if (fresh.data.is_voided) {
          setIsEditingInfo(false);
          setConfirmVoid(false);
        }
      } else {
        toast.error(fresh.error || "Gagal memuat ulang detail order.");
      }
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsReloading(false);
    }
  };

  const itemsTotal = items.reduce(
    (sum, item) => sum + (item.subtotal ?? item.qty * item.unit_price),
    0
  );
  const externalsTotal = externals.reduce((sum, ext) => sum + ext.price, 0);
  const resolvedGrandTotal =
    Number.isFinite(Number(order.total_amount)) &&
    order.total_amount !== null &&
    order.total_amount !== undefined
      ? Number(order.total_amount)
      : itemsTotal + externalsTotal;

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingInfo) return;
    setIsSavingInfo(true);
    try {
      const res = await updateOrderInfoAction(order.id, {
        customer_name: editCustomerName,
        customer_phone: editCustomerPhone,
        notes: editNotes,
        batch_id: editBatchId,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan info order.");
        return;
      }

      toast.success("Informasi customer & catatan diperbarui.");
      setIsEditingInfo(false);
      await reloadDetail();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsSavingInfo(false);
    }
  };

  const handleChangeStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChangingStatus) return;
    if (!selectedStatus) {
      toast.error("Pilih status terlebih dahulu.");
      return;
    }
    setIsChangingStatus(true);
    try {
      const res = await changeOrderStatusAction(order.id, {
        status: selectedStatus,
        note: statusNote,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal mengubah status.");
        return;
      }

      toast.success("Status order berhasil diperbarui.");
      setStatusNote("");
      await reloadDetail();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsChangingStatus(false);
    }
  };

  const handleVoid = async () => {
    if (isVoiding) return;
    setIsVoiding(true);
    try {
      const res = await voidOrderAction(order.id);

      if (!res.success) {
        toast.error(res.error || "Gagal mem-void order.");
        return;
      }

      toast.success(`Order ${order.code} telah di-void.`);
      setConfirmVoid(false);
      setIsEditingInfo(false);
      await reloadDetail();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsVoiding(false);
    }
  };

  const copyText = async (text: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
  };

  const handleCopyTrackLink = async () => {
    const url = buildTrackOrderUrl(
      order.code,
      typeof window !== "undefined" ? window.location.origin : ""
    );

    try {
      await copyText(url);
      setCopiedTrackLink(true);
      toast.success("Link tracking berhasil disalin.");
      window.setTimeout(() => setCopiedTrackLink(false), 2000);
    } catch {
      toast.error("Gagal menyalin link tracking.");
    }
  };

  const handleCopyWaSummary = async () => {
    const url = buildTrackOrderUrl(
      order.code,
      typeof window !== "undefined" ? window.location.origin : ""
    );
    const summaryText = buildOrderWhatsAppSummary(order, url);

    try {
      await copyText(summaryText);
      setCopiedWaSummary(true);
      toast.success("Rincian tagihan WA berhasil disalin.");
      window.setTimeout(() => setCopiedWaSummary(false), 2000);
    } catch {
      toast.error("Gagal menyalin rincian tagihan WA.");
    }
  };

  const trackUrlForWa = buildTrackOrderUrl(
    order.code,
    typeof window !== "undefined" ? window.location.origin : ""
  );
  const waSummaryMessage = buildOrderWhatsAppSummary(order, trackUrlForWa);

  return (
    <>
      <div className="space-y-6 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Order</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyTrackLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copiedTrackLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Link2 className="h-3.5 w-3.5 text-[#2323FF] dark:text-[#00F0FF]" />
            )}
            <span>
              {copiedTrackLink ? "Link Disalin" : "Salin Link Tracking"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyWaSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
          >
            {copiedWaSummary ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedWaSummary ? "Rincian WA Disalin" : "Salin Rincian WA"}
            </span>
          </button>

          {!order.is_voided && (
            <button
              type="button"
              onClick={() => setIsWaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Kirim ke WA</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak / PDF</span>
          </button>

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
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-3.5 w-64" />
              </div>
              <Skeleton className="h-7 w-32" />
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-8" />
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
                  <Badge variant="neutral" className="px-3 text-xs">
                    {resolveOrderStatusLabel(order, statuses)}
                  </Badge>
                  {order.batch_title && (
                    <Badge variant="info" className="px-3 text-xs">
                      {order.batch_title}
                    </Badge>
                  )}
                  {isSuperAdmin && assignedPartner && (
                    <Link href={`/admin/po-batches/${assignedPartner.batchId}`}>
                      <Badge
                        variant="neutral"
                        className="cursor-pointer border border-indigo-200 bg-indigo-50 px-3 text-xs text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300"
                      >
                        Partner: {assignedPartner.partnerName} ({assignedPartner.title})
                      </Badge>
                    </Link>
                  )}
                  {order.is_voided && (
                    <Badge variant="danger" className="px-3 text-xs font-bold">
                      VOIDED
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Dibuat: {formatDateWIB(order.created_at)} • PIC:{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {order.pic_name || order.pic_email || "-"}
                  </span>
                </p>
              </div>

              <div className="text-right">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Order
                </p>
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {formatIDR(resolvedGrandTotal)}
                </p>
              </div>
            </div>

            {isEditingInfo && !order.is_voided ? (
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
                      PO Batch
                    </label>
                    <select
                      value={editBatchId}
                      onChange={(e) => setEditBatchId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="">Tanpa PO Batch (Lepas Batch)</option>
                      {poBatches.map((b) => {
                        const closeLabel = formatBatchEndDateID(b.end_date);
                        return (
                          <option key={b.id} value={b.id}>
                            {b.title}
                            {closeLabel ? ` — Tutup ${closeLabel}` : ""}
                          </option>
                        );
                      })}
                    </select>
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
                <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Customer</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {order.customer_name}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">
                      Telepon / WhatsApp
                    </p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {order.customer_phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">PO Batch</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {order.batch_title || "-"}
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
                      setEditBatchId(order.batch_id || "");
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

          <OrderItemsSection
            orderId={order.id}
            items={items}
            isVoided={order.is_voided}
            activeYuanRate={activeYuanRate}
            onUpdated={reloadDetail}
          />

          <OrderExternalSection
            orderId={order.id}
            externals={externals}
            isVoided={order.is_voided}
            onUpdated={reloadDetail}
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
              Ringkasan Total Keseluruhan
            </h2>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <dt>Pembayaran 1 — Harga Barang</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatIDR(itemsTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <dt>Pembayaran 2 — Ongkir China–Indonesia &amp; Tambahan</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {externals.length > 0 ? (
                    formatIDR(externalsTotal)
                  ) : (
                    <span className="font-normal italic text-slate-400">
                      Belum diinput
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                <dt>Total Keseluruhan (Barang + Ongkir)</dt>
                <dd>{formatIDR(resolvedGrandTotal)}</dd>
              </div>
            </dl>
          </div>

          {isSuperAdmin && (
            <OrderPaymentsSection
              orderId={order.id}
              orderCode={order.code}
              customerName={order.customer_name || "Customer"}
              customerPhone={order.customer_phone || ""}
              orderTotal={resolvedGrandTotal}
              isVoided={Boolean(order.is_voided)}
              initialPayments={initialPayments}
              initialReversals={initialReversals}
              paymentTypes={paymentTypes}
              bankAccounts={bankAccounts}
              banks={banks}
              statuses={statuses}
              currentOrderStatusCode={resolveOrderStatusCode(order, statuses)}
              onOrderStatusUpdated={reloadDetail}
            />
          )}

          <OrderTimeline events={events} />
        </>
      )}

      <SendOrderWhatsAppModal
        isOpen={isWaModalOpen}
        initialPhone={order.customer_phone || ""}
        initialMessage={waSummaryMessage}
        customerName={order.customer_name || "Customer"}
        orderCode={order.code}
        onClose={() => setIsWaModalOpen(false)}
      />
      </div>

      <OrderInvoicePrintView
        orderCode={order.code}
        createdAt={order.created_at}
        statusLabel={resolveOrderStatusLabel(order, statuses)}
        batchTitle={order.batch_title}
        customerName={order.customer_name}
        customerPhone={order.customer_phone}
        isVoided={Boolean(order.is_voided)}
        items={items}
        externals={externals}
        itemsTotal={itemsTotal}
        externalsTotal={externalsTotal}
        grandTotal={resolvedGrandTotal}
        payments={initialPayments}
        reversals={initialReversals}
      />
    </>
  );
}
