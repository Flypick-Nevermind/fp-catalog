"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Ban,
  CheckCircle2,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Split,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  approveOrRejectOrderPaymentAction,
  cancelOrderPaymentAction,
  createAdminOrderPaymentAction,
  createAdminOrderPaymentReversalAction,
  listAdminOrderPaymentReversalsAction,
  listAdminOrderPaymentsAction,
  uploadOrderPaymentProofAction,
} from "@/app/actions/order-payments";
import type { OrderStatusItem } from "@/app/actions/order-statuses";
import { changeOrderStatusAction } from "@/app/actions/orders";
import { uploadProductImageAction } from "@/app/actions/product";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import PartialPaymentModal from "@/components/molecules/PartialPaymentModal";
import SendOrderWhatsAppModal from "@/components/molecules/SendOrderWhatsAppModal";
import { compressPaymentProofImage } from "@/lib/payment-image-compress";
import {
  type BankAccountItem,
  type BankItem,
  buildPaymentWhatsAppMessage,
  buildRefundWhatsAppMessage,
  canApproveOrRejectOrderPayment,
  canCancelOrderPayment,
  canUploadCustomerPaymentProof,
  computeOrderPaymentsSummary,
  notifyPaymentStatusUpdated,
  type OrderPaymentItem,
  type OrderPaymentReversalItem,
  type OrderPaymentTypeItem,
  resolvePaymentApprovalBadge,
  suggestNextOrderStatus,
  validatePaymentProofFile,
  validatePaymentProofFormat,
} from "@/lib/payment-utils";
import { buildTrackOrderUrl } from "@/lib/public-orders";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface OrderPaymentsSectionProps {
  orderId: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  orderTotal: number;
  isVoided: boolean;
  initialPayments: OrderPaymentItem[];
  initialReversals: OrderPaymentReversalItem[];
  paymentTypes: OrderPaymentTypeItem[];
  bankAccounts: BankAccountItem[];
  banks: BankItem[];
  statuses?: OrderStatusItem[];
  currentOrderStatusCode?: string;
  onOrderStatusUpdated?: () => Promise<void> | void;
}

export default function OrderPaymentsSection({
  orderId,
  orderCode,
  customerName,
  customerPhone,
  orderTotal,
  isVoided,
  initialPayments,
  initialReversals,
  paymentTypes,
  bankAccounts,
  banks,
  statuses = [],
  currentOrderStatusCode = "",
  onOrderStatusUpdated,
}: OrderPaymentsSectionProps) {
  const [payments, setPayments] = useState<OrderPaymentItem[]>(initialPayments);
  const [reversals, setReversals] =
    useState<OrderPaymentReversalItem[]>(initialReversals);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const defaultActiveBankAccountId = useMemo(() => {
    const active = bankAccounts.find((a) => a.is_active);
    return active?.id || bankAccounts[0]?.id || "";
  }, [bankAccounts]);

  const summary = useMemo(
    () => computeOrderPaymentsSummary(orderTotal, payments, reversals),
    [orderTotal, payments, reversals]
  );

  // Create Bill State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [payTypeId, setPayTypeId] = useState(paymentTypes[0]?.id || "");
  const [payBankAccId, setPayBankAccId] = useState(defaultActiveBankAccountId);
  const [payAmount, setPayAmount] = useState("");
  const [payImageUrl, setPayImageUrl] = useState("");
  const [payNote, setPayNote] = useState("");
  const [isUploadingPayImg, setIsUploadingPayImg] = useState(false);
  const [isCreatingPay, setIsCreatingPay] = useState(false);

  // Review Payment State
  const [reviewTarget, setReviewTarget] = useState<{
    payment: OrderPaymentItem;
    action: "approve" | "reject" | "cancel";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [uploadingBillId, setUploadingBillId] = useState<string | null>(null);
  const [partialTarget, setPartialTarget] = useState<OrderPaymentItem | null>(
    null
  );

  // Reversal / Refund State
  const [isReversalOpen, setIsReversalOpen] = useState(false);
  const [revBankId, setRevBankId] = useState(banks[0]?.id || "");
  const [revAccName, setRevAccName] = useState("");
  const [revAccNumber, setRevAccNumber] = useState("");
  const [revAmount, setRevAmount] = useState("");
  const [revImageUrl, setRevImageUrl] = useState("");
  const [revNote, setRevNote] = useState("");
  const [isUploadingRevImg, setIsUploadingRevImg] = useState(false);
  const [isCreatingRev, setIsCreatingRev] = useState(false);

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [waMessageModal, setWaMessageModal] = useState<string | null>(null);
  const [dismissedPaidPrompt, setDismissedPaidPrompt] = useState(false);
  const [targetOrderStatus, setTargetOrderStatus] = useState("");
  const [isUpdatingOrderStatus, setIsUpdatingOrderStatus] = useState(false);

  const suggestedStatus = useMemo(
    () => suggestNextOrderStatus(statuses, currentOrderStatusCode),
    [statuses, currentOrderStatusCode]
  );

  useEffect(() => {
    if (suggestedStatus?.code) {
      setTargetOrderStatus(suggestedStatus.code);
    }
  }, [suggestedStatus?.code]);

  const currentStatusLabel = useMemo(() => {
    const found = statuses.find(
      (s) => s.code.toLowerCase() === currentOrderStatusCode.toLowerCase()
    );
    return found?.name || currentOrderStatusCode || "Saat Ini";
  }, [statuses, currentOrderStatusCode]);

  const showPaidStatusPrompt =
    !isVoided &&
    !dismissedPaidPrompt &&
    orderTotal > 0 &&
    summary.totalApprovedPaid > 0 &&
    summary.remainingDue === 0 &&
    suggestedStatus !== null;

  const handleQuickOrderStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderStatus || isUpdatingOrderStatus) return;
    setIsUpdatingOrderStatus(true);
    try {
      const res = await changeOrderStatusAction(orderId, {
        status: targetOrderStatus,
        note: "Pembayaran lunas (update cepat dari section pembayaran)",
      });
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui status order.");
        return;
      }
      toast.success("Status order berhasil diperbarui.");
      setDismissedPaidPrompt(true);
      await onOrderStatusUpdated?.();
    } finally {
      setIsUpdatingOrderStatus(false);
    }
  };

  const openPaymentWa = (payment: OrderPaymentItem) => {
    const trackUrl = buildTrackOrderUrl(
      orderCode,
      typeof window !== "undefined" ? window.location.origin : ""
    );
    setWaMessageModal(
      buildPaymentWhatsAppMessage({
        orderCode,
        customerName,
        payment,
        trackUrl,
      })
    );
  };

  const openRefundWa = (reversal: OrderPaymentReversalItem) => {
    const trackUrl = buildTrackOrderUrl(
      orderCode,
      typeof window !== "undefined" ? window.location.origin : ""
    );
    setWaMessageModal(
      buildRefundWhatsAppMessage({
        orderCode,
        customerName,
        reversal,
        trackUrl,
      })
    );
  };

  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);

  useEffect(() => {
    setReversals(initialReversals);
  }, [initialReversals]);

  const handleUploadBillProof = async (
    paymentId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    const formatCheck = validatePaymentProofFormat({
      name: file.name,
      type: file.type,
    });
    if (!formatCheck.ok) {
      toast.error(formatCheck.error);
      return;
    }

    setUploadingBillId(paymentId);
    try {
      const preparedFile = await compressPaymentProofImage(file);
      const validation = validatePaymentProofFile({
        name: preparedFile.name,
        type: preparedFile.type,
        size: preparedFile.size,
      });
      if (!validation.ok) {
        toast.error(validation.error);
        return;
      }

      const fd = new FormData();
      fd.append("file", preparedFile);
      const res = await uploadOrderPaymentProofAction(paymentId, fd, orderId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengunggah bukti pembayaran.");
        return;
      }
      toast.success(
        "Bukti pembayaran diunggah. Status sekarang Menunggu Verifikasi dan siap disetujui/ditolak."
      );
      await reloadPaymentsData();
    } finally {
      setUploadingBillId(null);
    }
  };

  const reloadPaymentsData = async () => {
    setIsRefreshing(true);
    try {
      const [payRes, revRes] = await Promise.all([
        listAdminOrderPaymentsAction({ order_id: orderId }),
        listAdminOrderPaymentReversalsAction(orderId),
      ]);
      if (payRes.success && payRes.data) setPayments(payRes.data);
      if (revRes.success && revRes.data) setReversals(revRes.data);
      notifyPaymentStatusUpdated();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleUploadProof = async (
    file: File | undefined,
    setBusy: (v: boolean) => void,
    onSuccess: (url: string) => void
  ) => {
    if (!file) return;
    const formatCheck = validatePaymentProofFormat({
      name: file.name,
      type: file.type,
    });
    if (!formatCheck.ok) {
      toast.error(formatCheck.error);
      return;
    }
    setBusy(true);
    try {
      const preparedFile = await compressPaymentProofImage(file);
      const validation = validatePaymentProofFile({
        name: preparedFile.name,
        type: preparedFile.type,
        size: preparedFile.size,
      });
      if (!validation.ok) {
        toast.error(validation.error);
        return;
      }
      const fd = new FormData();
      fd.append("file", preparedFile);
      const res = await uploadProductImageAction(fd);
      if (!res.success || !res.data?.url) {
        toast.error(res.error || "Gagal mengunggah gambar bukti.");
        return;
      }
      onSuccess(res.data.url);
      toast.success("Bukti gambar berhasil diunggah.");
    } finally {
      setBusy(false);
    }
  };

  const openCreateForm = () => {
    setPayTypeId((prev) => prev || paymentTypes[0]?.id || "");
    setPayBankAccId((prev) => prev || defaultActiveBankAccountId);
    setPayAmount(summary.remainingDue > 0 ? String(summary.remainingDue) : "");
    setPayImageUrl("");
    setPayNote("");
    setIsCreateOpen(true);
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingPay(true);
    try {
      const res = await createAdminOrderPaymentAction({
        order_id: orderId,
        order_payment_type_id: payTypeId,
        bank_account_id: payBankAccId,
        order_payment_amount: Number(payAmount),
        order_payment_image: payImageUrl || undefined,
        order_payment_approval_note: payNote || undefined,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal membuat tagihan pembayaran.");
        return;
      }
      toast.success("Tagihan pembayaran berhasil dibuat.");
      setIsCreateOpen(false);
      await reloadPaymentsData();
    } finally {
      setIsCreatingPay(false);
    }
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setIsSubmittingReview(true);
    try {
      const res =
        reviewTarget.action === "cancel"
          ? await cancelOrderPaymentAction(reviewTarget.payment.id, {
              note: reviewNote,
              orderId,
            })
          : await approveOrRejectOrderPaymentAction(reviewTarget.payment.id, {
              approval: reviewTarget.action,
              note: reviewNote,
              orderId,
            });
      if (!res.success) {
        toast.error(res.error || "Gagal memproses status pembayaran.");
        return;
      }
      toast.success("Status pembayaran diperbarui.");
      setReviewTarget(null);
      setReviewNote("");
      await reloadPaymentsData();
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleCreateReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingRev(true);
    try {
      const res = await createAdminOrderPaymentReversalAction({
        order_id: orderId,
        bank_id: revBankId,
        bank_account_name: revAccName,
        bank_account_number: revAccNumber,
        amount: Number(revAmount),
        url_image: revImageUrl,
        note: revNote || undefined,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat refund pembayaran.");
        return;
      }
      toast.success("Refund pembayaran berhasil dicatat.");
      setIsReversalOpen(false);
      setRevAccName("");
      setRevAccNumber("");
      setRevAmount("");
      setRevImageUrl("");
      setRevNote("");
      await reloadPaymentsData();
    } finally {
      setIsCreatingRev(false);
    }
  };

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Tagihan, Pembayaran &amp; Refund Order
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reloadPaymentsData}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
          {!isVoided && (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsReversalOpen((v) => !v);
                  setRevBankId((prev) => prev || banks[0]?.id || "");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Catat Refund</span>
              </button>
              <button
                type="button"
                onClick={
                  isCreateOpen ? () => setIsCreateOpen(false) : openCreateForm
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isCreateOpen ? "Tutup Form" : "Buat Tagihan"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
            Sudah Lunas
          </p>
          {isRefreshing ? (
            <Skeleton className="mt-1.5 h-5 w-20" />
          ) : (
            <p className="mt-0.5 text-sm font-extrabold text-emerald-900 dark:text-white">
              {formatIDR(summary.totalApprovedPaid)}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/25">
          <p className="text-[11px] font-medium text-indigo-800 dark:text-indigo-300">
            Pending / Verifikasi
          </p>
          {isRefreshing ? (
            <Skeleton className="mt-1.5 h-5 w-20" />
          ) : (
            <p className="mt-0.5 text-sm font-extrabold text-indigo-900 dark:text-white">
              {formatIDR(
                summary.totalWaitingApproval + summary.totalWaitingPayment
              )}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/25">
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
            Total Refund
          </p>
          {isRefreshing ? (
            <Skeleton className="mt-1.5 h-5 w-20" />
          ) : (
            <p className="mt-0.5 text-sm font-extrabold text-amber-900 dark:text-white">
              {formatIDR(summary.totalRefunded)}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Sisa Tagihan
          </p>
          {isRefreshing ? (
            <Skeleton className="mt-1.5 h-5 w-20" />
          ) : (
            <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
              {formatIDR(summary.remainingDue)}
            </p>
          )}
        </div>
      </div>

      {/* Prompt 1-Klik Update Status Order Saat Lunas */}
      {showPaidStatusPrompt && (
        <form
          onSubmit={handleQuickOrderStatusUpdate}
          className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/50 dark:bg-emerald-950/25"
        >
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
              Pembayaran Sudah Lunas (Sisa Tagihan Rp 0)
            </p>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
              Status order saat ini masih{" "}
              <strong>{currentStatusLabel}</strong>. Pindahkan status order
              sekarang?
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetOrderStatus}
              onChange={(e) => setTargetOrderStatus(e.target.value)}
              className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-100"
            >
              {statuses
                .filter(
                  (s) =>
                    s.code.toLowerCase() !==
                    currentOrderStatusCode.toLowerCase()
                )
                .map((s) => (
                  <option key={s.id} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
            </select>
            <button
              type="submit"
              disabled={isUpdatingOrderStatus || !targetOrderStatus}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {isUpdatingOrderStatus && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              <span>Update Status</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedPaidPrompt(true)}
              className="rounded-xl px-2 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
            >
              Nanti
            </button>
          </div>
        </form>
      )}

      {/* Create Tagihan Form */}
      {isCreateOpen && (
        <form
          onSubmit={handleCreatePayment}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Buat Tagihan Pembayaran Baru
            </p>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Tipe Pembayaran <span className="text-red-500">*</span>
              </label>
              <select
                value={payTypeId}
                onChange={(e) => setPayTypeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              >
                <option value="">-- Pilih Tipe --</option>
                {paymentTypes.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.payment_type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Rekening Tujuan <span className="text-red-500">*</span>
              </label>
              <select
                value={payBankAccId}
                onChange={(e) => setPayBankAccId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              >
                <option value="">-- Pilih Rekening --</option>
                {bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bank_code || acc.bank_name || "BANK"} •{" "}
                    {acc.account_number} ({acc.account_name})
                    {acc.is_active ? " [Aktif]" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nominal (Rp) <span className="text-red-500">*</span>
                </label>
                {summary.remainingDue > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(summary.remainingDue))}
                    className="text-[10px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Isi Sisa ({formatIDR(summary.remainingDue)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="100000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Bukti Bayar (Opsional)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={payImageUrl}
                  onChange={(e) => setPayImageUrl(e.target.value)}
                  placeholder="https://... atau unggah file"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  {isUploadingPayImg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={isUploadingPayImg}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      handleUploadProof(file, setIsUploadingPayImg, setPayImageUrl);
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Mis: Tagihan DP 50%"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreatingPay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isCreatingPay && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan Tagihan</span>
            </button>
          </div>
        </form>
      )}

      {/* Catat Refund Form */}
      {isReversalOpen && (
        <form
          onSubmit={handleCreateReversal}
          className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              Catat Pengembalian Dana / Refund Customer
            </p>
            <button
              type="button"
              onClick={() => setIsReversalOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Bank Tujuan Customer <span className="text-red-500">*</span>
              </label>
              <select
                value={revBankId}
                onChange={(e) => setRevBankId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              >
                <option value="">-- Pilih Bank --</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bank_code} — {b.bank_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Nama Rekening <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={revAccName}
                onChange={(e) => setRevAccName(e.target.value)}
                placeholder="Nama penerima refund"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                No. Rekening <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={revAccNumber}
                onChange={(e) => setRevAccNumber(e.target.value)}
                placeholder="No. rekening customer"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Nominal Refund <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                value={revAmount}
                onChange={(e) => setRevAmount(e.target.value)}
                placeholder="50000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Bukti Transfer Refund <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={revImageUrl}
                  onChange={(e) => setRevImageUrl(e.target.value)}
                  placeholder="https://... atau unggah file"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  {isUploadingRevImg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={isUploadingRevImg}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      handleUploadProof(file, setIsUploadingRevImg, setRevImageUrl);
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Catatan Refund (Opsional)
              </label>
              <input
                type="text"
                value={revNote}
                onChange={(e) => setRevNote(e.target.value)}
                placeholder="Alasan / keterangan refund..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsReversalOpen(false)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreatingRev}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isCreatingRev && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan Refund</span>
            </button>
          </div>
        </form>
      )}

      {/* List Tagihan Pembayaran */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold tracking-wide text-slate-600 uppercase dark:text-slate-400">
          Daftar Tagihan Pembayaran ({payments.length})
        </h3>

        {isRefreshing ? (
          <div className="space-y-2.5">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-28 rounded-full" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-3 w-52" />
                </div>
                <div className="flex gap-1.5">
                  <Skeleton className="h-8 w-20 rounded-xl" />
                  <Skeleton className="h-8 w-20 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Belum ada tagihan pembayaran untuk order ini.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {payments.map((payment) => {
              const badge = resolvePaymentApprovalBadge(
                payment.approval_status
              );
              const canApproveReject = canApproveOrRejectOrderPayment(
                payment.approval_status
              );
              const canCancel = canCancelOrderPayment(payment.approval_status);
              const canUploadProof = canUploadCustomerPaymentProof(
                payment.approval_status
              );
              return (
                <li
                  key={payment.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badge.tone}>{badge.label}</Badge>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {payment.payment_type_label || "Tagihan"}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {formatIDR(payment.amount)}
                      </span>
                    </div>
                    {(payment.bank_name ||
                      payment.bank_code ||
                      payment.account_number) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Tujuan: {payment.bank_code || payment.bank_name}{" "}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          {payment.account_number || ""}
                        </span>{" "}
                        {payment.account_name ? `a.n. ${payment.account_name}` : ""}
                      </p>
                    )}
                    {payment.approval_note && (
                      <p className="text-[11px] italic text-slate-600 dark:text-slate-300">
                        Catatan: {payment.approval_note}
                      </p>
                    )}
                    {payment.created_at && (
                      <p className="text-[10px] text-slate-400">
                        Dibuat: {formatDateWIB(payment.created_at)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {payment.image_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImageUrl(payment.image_url || null)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Bukti</span>
                      </button>
                    )}
                    {canUploadProof && (
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
                        {uploadingBillId === payment.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {uploadingBillId === payment.id
                            ? "Mengunggah..."
                            : "Upload Bukti"}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingBillId === payment.id}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            handleUploadBillProof(payment.id, file);
                          }}
                        />
                      </label>
                    )}
                    {canApproveReject && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ payment, action: "approve" });
                            setReviewNote("");
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget({ payment, action: "reject" });
                            setReviewNote("");
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                        {payment.amount > 1 && (
                          <button
                            type="button"
                            onClick={() => setPartialTarget(payment)}
                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
                          >
                            <Split className="h-3.5 w-3.5" />
                            <span>Terima Parsial</span>
                          </button>
                        )}
                      </>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ payment, action: "cancel" });
                          setReviewNote("");
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Batal</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openPaymentWa(payment)}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                      title="Kirim info tagihan/pembayaran via WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>
                        {badge.normalized === "waiting_payment"
                          ? "Tagih WA"
                          : "Kirim WA"}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* List Riwayat Refund */}
      {reversals.length > 0 && (
        <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="text-xs font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
            Riwayat Refund / Pengembalian Dana ({reversals.length})
          </h3>
          <ul className="space-y-2">
            {reversals.map((rev) => (
              <li
                key={rev.id}
                className="flex flex-col gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/40 dark:bg-amber-950/20"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">REFUND</Badge>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {formatIDR(rev.amount)}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      ke {rev.bank_code || rev.bank_name || "Bank"}{" "}
                      <span className="font-mono font-semibold">
                        {rev.bank_account_number}
                      </span>{" "}
                      ({rev.bank_account_name})
                    </span>
                  </div>
                  {rev.note && (
                    <p className="text-[11px] italic text-slate-600 dark:text-slate-300">
                      Catatan: {rev.note}
                    </p>
                  )}
                  {rev.created_at && (
                    <p className="text-[10px] text-slate-400">
                      {formatDateWIB(rev.created_at)}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                  {rev.url_image && (
                    <button
                      type="button"
                      onClick={() => setPreviewImageUrl(rev.url_image || null)}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Bukti Refund</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openRefundWa(rev)}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                    title="Kirim info refund ke WhatsApp customer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Kirim WA</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Preview Bukti
              </span>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImageUrl}
              alt="Bukti pembayaran"
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Review Confirm Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmReview}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {reviewTarget.action === "approve"
                  ? "Setujui Pembayaran"
                  : reviewTarget.action === "reject"
                    ? "Tolak Pembayaran"
                    : "Batalkan Tagihan"}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {reviewTarget.payment.payment_type_label || "Tagihan"} —{" "}
              {formatIDR(reviewTarget.payment.amount)}
            </p>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Catatan (opsional)
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Catatan verifikasi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmittingReview}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  reviewTarget.action === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : reviewTarget.action === "reject"
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-slate-900 hover:bg-slate-800"
                }`}
              >
                {isSubmittingReview && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Konfirmasi</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {partialTarget && (
        <PartialPaymentModal
          payment={partialTarget}
          paymentTypes={paymentTypes}
          bankAccounts={bankAccounts}
          onClose={() => setPartialTarget(null)}
          onSuccess={reloadPaymentsData}
        />
      )}

      <SendOrderWhatsAppModal
        isOpen={waMessageModal !== null}
        initialPhone={customerPhone}
        initialMessage={waMessageModal || ""}
        customerName={customerName || "Customer"}
        orderCode={orderCode}
        onClose={() => setWaMessageModal(null)}
      />
    </section>
  );
}
