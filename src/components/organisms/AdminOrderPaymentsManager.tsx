"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Split,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  approveOrRejectOrderPaymentAction,
  cancelOrderPaymentAction,
  createOrderPaymentTypeAction,
  deleteOrderPaymentTypeAction,
  listAdminOrderPaymentsAction,
  listOrderPaymentTypesAction,
  updateOrderPaymentTypeAction,
  uploadOrderPaymentProofAction,
} from "@/app/actions/order-payments";
import { listPoBatchOrdersAction } from "@/app/actions/po-batches";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import PartialPaymentModal from "@/components/molecules/PartialPaymentModal";
import { compressPaymentProofImage } from "@/lib/payment-image-compress";
import type { PoBatchOut } from "@/lib/po-batch";
import {
  type BankAccountItem,
  buildOrderPaymentsCsv,
  canApproveOrRejectOrderPayment,
  canCancelOrderPayment,
  canUploadCustomerPaymentProof,
  notifyPaymentStatusUpdated,
  type OrderPaymentItem,
  type OrderPaymentTypeItem,
  resolvePaymentApprovalBadge,
  validatePaymentProofFile,
  validatePaymentProofFormat,
} from "@/lib/payment-utils";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminOrderPaymentsManagerProps {
  initialPayments: OrderPaymentItem[];
  initialPaymentTypes: OrderPaymentTypeItem[];
  initialBankAccounts?: BankAccountItem[];
  initialPoBatches?: PoBatchOut[];
  initialError?: string | null;
}

const APPROVAL_FILTER_OPTIONS = [
  { value: "", label: "Semua Status" },
  { value: "waiting_approval", label: "Menunggu Verifikasi" },
  { value: "waiting_payment", label: "Menunggu Pembayaran" },
  { value: "approve", label: "Disetujui / Lunas" },
  { value: "reject", label: "Ditolak" },
  { value: "cancel", label: "Dibatalkan" },
];

export default function AdminOrderPaymentsManager({
  initialPayments,
  initialPaymentTypes,
  initialBankAccounts = [],
  initialPoBatches = [],
  initialError = null,
}: AdminOrderPaymentsManagerProps) {
  const [activeTab, setActiveTab] = useState<"payments" | "types">("payments");
  const [payments, setPayments] = useState<OrderPaymentItem[]>(initialPayments);
  const [paymentTypes, setPaymentTypes] =
    useState<OrderPaymentTypeItem[]>(initialPaymentTypes);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [partialTarget, setPartialTarget] = useState<OrderPaymentItem | null>(
    null
  );

  const [approvalFilter, setApprovalFilter] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [batchOrderIds, setBatchOrderIds] = useState<Set<string> | null>(null);
  const [isLoadingBatchOrders, setIsLoadingBatchOrders] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingPayments, setIsLoadingPayments] = useState(false);

  // Proof Preview Modal
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Action Review Modal
  const [reviewTarget, setReviewTarget] = useState<{
    payment: OrderPaymentItem;
    action: "approve" | "reject" | "cancel";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [uploadingPaymentId, setUploadingPaymentId] = useState<string | null>(
    null
  );

  // Payment Types CRUD
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeName, setTypeName] = useState("");
  const [typeDesc, setTypeDesc] = useState("");
  const [isSavingType, setIsSavingType] = useState(false);
  const [deletingTypeId, setDeletingTypeId] = useState<string | null>(null);

  const reloadPayments = useCallback(
    async (filterApproval = approvalFilter) => {
      setIsLoadingPayments(true);
      try {
        const res = await listAdminOrderPaymentsAction(
          filterApproval ? { approval: filterApproval } : undefined
        );
        if (!res.success) {
          const errMsg = res.error || "Gagal memuat pembayaran order.";
          setLoadError(errMsg);
          toast.error(errMsg);
          return;
        }
        setLoadError(null);
        setPayments(res.data || []);
        notifyPaymentStatusUpdated();
      } finally {
        setIsLoadingPayments(false);
      }
    },
    [approvalFilter]
  );

  useEffect(() => {
    if (!approvalFilter) {
      setPayments(initialPayments);
    }
  }, [initialPayments, approvalFilter]);

  useEffect(() => {
    setPaymentTypes(initialPaymentTypes);
  }, [initialPaymentTypes]);

  useEffect(() => {
    void reloadPayments("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reloadTypes = async () => {
    const res = await listOrderPaymentTypesAction();
    if (res.success && res.data) {
      setPaymentTypes(res.data);
    }
  };

  const handleUploadBillProof = async (
    payment: OrderPaymentItem,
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

    setUploadingPaymentId(payment.id);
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
      const res = await uploadOrderPaymentProofAction(
        payment.id,
        fd,
        payment.order_id
      );
      if (!res.success) {
        toast.error(res.error || "Gagal mengunggah bukti pembayaran.");
        return;
      }
      toast.success(
        "Bukti pembayaran diunggah. Status kini Menunggu Verifikasi."
      );
      await reloadPayments();
    } finally {
      setUploadingPaymentId(null);
    }
  };

  const handleBatchFilterChange = async (batchId: string) => {
    setSelectedBatchId(batchId);
    if (!batchId) {
      setBatchOrderIds(null);
      return;
    }

    setIsLoadingBatchOrders(true);
    try {
      const collected = new Set<string>();
      let page = 1;
      let total = Infinity;

      while (collected.size < total) {
        const res = await listPoBatchOrdersAction(batchId, {
          page,
          per_page: 100,
        });
        if (!res.success || !res.data) {
          toast.error(res.error || "Gagal memuat order untuk PO batch ini.");
          setBatchOrderIds(new Set());
          return;
        }
        const items = res.data.items || [];
        for (const ord of items) {
          if (ord.id) collected.add(ord.id);
        }
        total = res.data.total ?? items.length;
        if (items.length === 0 || items.length < 100) break;
        page += 1;
      }

      setBatchOrderIds(collected);
    } finally {
      setIsLoadingBatchOrders(false);
    }
  };

  const selectedBatch = useMemo(
    () => initialPoBatches.find((b) => b.id === selectedBatchId) || null,
    [initialPoBatches, selectedBatchId]
  );

  const batchScopedPayments = useMemo(() => {
    if (!selectedBatchId || batchOrderIds === null) return payments;
    return payments.filter((p) => batchOrderIds.has(p.order_id));
  }, [payments, selectedBatchId, batchOrderIds]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return batchScopedPayments;
    return batchScopedPayments.filter((p) =>
      [
        p.order_code,
        p.order_id,
        p.payment_type_label,
        p.bank_name,
        p.bank_code,
        p.account_name,
        p.account_number,
        p.approval_note,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [batchScopedPayments, searchQuery]);

  const stats = useMemo(() => {
    let waitingApprovalCount = 0;
    let waitingPaymentCount = 0;
    let approvedSum = 0;
    for (const p of batchScopedPayments) {
      const badge = resolvePaymentApprovalBadge(p.approval_status);
      if (badge.normalized === "waiting_approval") waitingApprovalCount += 1;
      else if (badge.normalized === "waiting_payment") waitingPaymentCount += 1;
      else if (badge.normalized === "approve") approvedSum += p.amount;
    }
    return { waitingApprovalCount, waitingPaymentCount, approvedSum };
  }, [batchScopedPayments]);

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setIsSubmittingReview(true);
    try {
      const res =
        reviewTarget.action === "cancel"
          ? await cancelOrderPaymentAction(reviewTarget.payment.id, {
              note: reviewNote,
              orderId: reviewTarget.payment.order_id,
            })
          : await approveOrRejectOrderPaymentAction(reviewTarget.payment.id, {
              approval: reviewTarget.action,
              note: reviewNote,
              orderId: reviewTarget.payment.order_id,
            });

      if (!res.success) {
        toast.error(res.error || "Gagal memproses pembayaran.");
        return;
      }

      toast.success(
        reviewTarget.action === "approve"
          ? "Pembayaran disetujui."
          : reviewTarget.action === "reject"
            ? "Pembayaran ditolak."
            : "Tagihan pembayaran dibatalkan."
      );
      setReviewTarget(null);
      setReviewNote("");
      await reloadPayments();
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const resetTypeForm = () => {
    setEditingTypeId(null);
    setTypeName("");
    setTypeDesc("");
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingType(true);
    try {
      const res = editingTypeId
        ? await updateOrderPaymentTypeAction(editingTypeId, {
            payment_type: typeName,
            payment_type_desc: typeDesc,
          })
        : await createOrderPaymentTypeAction({
            payment_type: typeName,
            payment_type_desc: typeDesc,
          });
      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan tipe pembayaran.");
        return;
      }
      toast.success(
        editingTypeId
          ? "Tipe pembayaran diperbarui."
          : "Tipe pembayaran ditambahkan."
      );
      resetTypeForm();
      await reloadTypes();
    } finally {
      setIsSavingType(false);
    }
  };

  const handleDeleteType = async (item: OrderPaymentTypeItem) => {
    if (
      !window.confirm(
        `Hapus tipe pembayaran "${item.payment_type}"?`
      )
    ) {
      return;
    }
    setDeletingTypeId(item.id);
    try {
      const res = await deleteOrderPaymentTypeAction(item.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus tipe pembayaran.");
        return;
      }
      toast.success("Tipe pembayaran dihapus.");
      if (editingTypeId === item.id) resetTypeForm();
      await reloadTypes();
    } finally {
      setDeletingTypeId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Pembayaran Order &amp; Tipe Tagihan
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Verifikasi bukti transfer customer, kelola antrian pembayaran, dan atur
            master tipe pembayaran order.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {activeTab === "payments" && (
            <button
              type="button"
              onClick={() => {
                if (filteredPayments.length === 0) return;
                const csv = buildOrderPaymentsCsv(filteredPayments, {
                  batchTitle: selectedBatch?.title,
                });
                const blob = new Blob([csv], {
                  type: "text/csv;charset=utf-8;",
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                const dateSlug = new Date().toISOString().slice(0, 10);
                const batchSlug = selectedBatch?.title
                  ? `-${selectedBatch.title
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/(^-|-$)/g, "")}`
                  : "";
                a.href = url;
                a.download = `rekap-pembayaran${batchSlug}-${dateSlug}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                toast.success(
                  `Berhasil export ${filteredPayments.length} data pembayaran ke CSV.`
                );
              }}
              disabled={filteredPayments.length === 0 || isLoadingBatchOrders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV ({filteredPayments.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              reloadPayments();
              reloadTypes();
            }}
            disabled={isLoadingPayments}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingPayments ? "animate-spin" : ""}`}
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("payments")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === "payments"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          <span>Antrian Pembayaran ({payments.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("types")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === "types"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Master Tipe Pembayaran ({paymentTypes.length})</span>
        </button>
      </div>

      {activeTab === "payments" ? (
        <div className="space-y-4">
          {loadError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <div className="flex-1">
                <p className="font-semibold">Gagal Memuat Antrian Pembayaran</p>
                <p className="mt-0.5">{loadError}</p>
              </div>
            </div>
          )}
          {/* Quick Stats */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/25">
              <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                Menunggu Verifikasi Admin
              </p>
              {isLoadingPayments || isLoadingBatchOrders ? (
                <Skeleton className="mt-2 h-6 w-12" />
              ) : (
                <p className="mt-1 text-xl font-extrabold text-indigo-900 dark:text-white">
                  {stats.waitingApprovalCount}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/25">
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Menunggu Transfer Customer
              </p>
              {isLoadingPayments || isLoadingBatchOrders ? (
                <Skeleton className="mt-2 h-6 w-12" />
              ) : (
                <p className="mt-1 text-xl font-extrabold text-amber-900 dark:text-white">
                  {stats.waitingPaymentCount}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
              <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                {selectedBatch
                  ? `Total Disetujui • ${selectedBatch.title}`
                  : "Total Disetujui"}
              </p>
              {isLoadingPayments || isLoadingBatchOrders ? (
                <Skeleton className="mt-2 h-6 w-28" />
              ) : (
                <p className="mt-1 text-xl font-extrabold text-emerald-900 dark:text-white">
                  {formatIDR(stats.approvedSum)}
                </p>
              )}
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode order, tipe pembayaran, bank, atau catatan..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <select
              value={selectedBatchId}
              onChange={(e) => {
                void handleBatchFilterChange(e.target.value);
              }}
              disabled={isLoadingBatchOrders}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">
                {isLoadingBatchOrders
                  ? "Memuat Batch PO..."
                  : "Semua Batch PO"}
              </option>
              {initialPoBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            <select
              value={approvalFilter}
              onChange={(e) => {
                const val = e.target.value;
                setApprovalFilter(val);
                reloadPayments(val);
              }}
              disabled={isLoadingPayments}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {APPROVAL_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* List */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {isLoadingPayments || isLoadingBatchOrders ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-5 w-28 rounded-full" />
                        <Skeleton className="h-4 w-36" />
                      </div>
                      <Skeleton className="h-5 w-24" />
                      <Skeleton className="h-3 w-56" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-8 w-24 rounded-xl" />
                      <Skeleton className="h-8 w-20 rounded-xl" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Tidak ada data pembayaran untuk filter ini.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPayments.map((payment) => {
                  const badge = resolvePaymentApprovalBadge(
                    payment.approval_status
                  );
                  const canApproveReject = canApproveOrRejectOrderPayment(
                    payment.approval_status
                  );
                  const canCancel = canCancelOrderPayment(
                    payment.approval_status
                  );
                  const canUploadProof = canUploadCustomerPaymentProof(
                    payment.approval_status
                  );

                  return (
                    <li
                      key={payment.id}
                      className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={badge.tone}>{badge.label}</Badge>
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {payment.payment_type_label || "Tagihan Order"}
                          </span>
                          {payment.order_id && (
                            <Link
                              href={`/admin/orders/${payment.order_id}`}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <span>
                                {payment.order_code ||
                                  payment.order_id.slice(0, 8)}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </div>

                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatIDR(payment.amount)}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {(payment.bank_name ||
                            payment.bank_code ||
                            payment.account_number) && (
                            <span>
                              Tujuan:{" "}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {payment.bank_code || payment.bank_name}{" "}
                                {payment.account_number || ""}
                              </strong>{" "}
                              {payment.account_name
                                ? `(${payment.account_name})`
                                : ""}
                            </span>
                          )}
                          {payment.created_at && (
                            <span>• {formatDateWIB(payment.created_at)}</span>
                          )}
                        </div>

                        {payment.approval_note && (
                          <p className="text-[11px] italic text-slate-600 dark:text-slate-300">
                            Catatan: {payment.approval_note}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {payment.image_url ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImageUrl(payment.image_url || null)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Lihat Bukti</span>
                          </button>
                        ) : (
                          <span className="text-[11px] italic text-slate-400">
                            Belum ada bukti
                          </span>
                        )}

                        {canUploadProof && (
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
                            {uploadingPaymentId === payment.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {uploadingPaymentId === payment.id
                                ? "Mengunggah..."
                                : "Upload Bukti"}
                            </span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                              className="hidden"
                              disabled={uploadingPaymentId === payment.id}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                handleUploadBillProof(payment, file);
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
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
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
                              className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-700"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Tolak</span>
                            </button>
                            {payment.amount > 1 && (
                              <button
                                type="button"
                                onClick={() => setPartialTarget(payment)}
                                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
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
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Batal</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* Tab 2: Master Tipe Pembayaran */
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveType}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingTypeId
                  ? "Edit Tipe Pembayaran"
                  : "Tambah Tipe Pembayaran"}
              </h3>
              {editingTypeId && (
                <button
                  type="button"
                  onClick={resetTypeForm}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800"
                >
                  <X className="h-3 w-3" /> Batal
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Nama Tipe Pembayaran <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={typeName}
                onChange={(e) => setTypeName(e.target.value)}
                placeholder="cth: DP / Pelunasan Barang / Ongkir Indo"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Deskripsi
              </label>
              <textarea
                rows={3}
                value={typeDesc}
                onChange={(e) => setTypeDesc(e.target.value)}
                placeholder="Keterangan singkat tipe pembayaran (opsional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingType}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isSavingType ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>
                {editingTypeId ? "Simpan Perubahan" : "Tambah Tipe Pembayaran"}
              </span>
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
              Daftar Tipe Pembayaran ({paymentTypes.length})
            </h3>
            {paymentTypes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada tipe pembayaran terdaftar.
              </p>
            ) : (
              <ul className="space-y-2">
                {paymentTypes.map((pt) => (
                  <li
                    key={pt.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {pt.payment_type}
                      </p>
                      {pt.payment_type_desc && (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {pt.payment_type_desc}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTypeId(pt.id);
                          setTypeName(pt.payment_type);
                          setTypeDesc(pt.payment_type_desc || "");
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteType(pt)}
                        disabled={deletingTypeId === pt.id}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                        title="Hapus"
                      >
                        {deletingTypeId === pt.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Modal Preview Bukti Transfer */}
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
                Bukti Pembayaran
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
              alt="Bukti transfer"
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Approval / Reject / Cancel */}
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
                    : "Batalkan Tagihan Pembayaran"}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {reviewTarget.payment.payment_type_label || "Tagihan Order"} —{" "}
                {formatIDR(reviewTarget.payment.amount)}
              </p>
              {reviewTarget.payment.order_code && (
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                  Order: {reviewTarget.payment.order_code}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Catatan (opsional)
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  reviewTarget.action === "reject"
                    ? "Alasan penolakan (mis: nominal tidak sesuai)"
                    : "Catatan verifikasi untuk customer/internal..."
                }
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
          bankAccounts={initialBankAccounts}
          onClose={() => setPartialTarget(null)}
          onSuccess={() => reloadPayments()}
        />
      )}
    </div>
  );
}
