"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Package,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import OrderTimeline from "@/components/molecules/OrderTimeline";
import OrderInvoicePrintView from "@/components/molecules/OrderInvoicePrintView";
import { groupLinesWithReversals } from "@/lib/order-utils";
import { compressPaymentProofImage } from "@/lib/payment-image-compress";
import {
  canUploadCustomerPaymentProof,
  computeOrderPaymentsSummary,
  type OrderPaymentItem,
  resolvePaymentApprovalBadge,
  validatePaymentProofFile,
  validatePaymentProofFormat,
} from "@/lib/payment-utils";
import {
  computePublicOrderSummary,
  isValidOrderCode,
  isValidPhoneLast4,
  normalizeOrderCode,
  PublicOrderTrackData,
  sanitizePhoneLast4,
  trackPublicOrder,
} from "@/lib/public-orders";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface PublicOrderTrackerProps {
  storeName?: string;
}

export default function PublicOrderTracker({
  storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK",
}: PublicOrderTrackerProps) {
  const searchParams = useSearchParams();
  const initialCodeParam = searchParams.get("code") || "";

  const [orderCode, setOrderCode] = useState(() =>
    normalizeOrderCode(initialCodeParam)
  );
  const [phoneLast4, setPhoneLast4] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicOrderTrackData | null>(null);
  const [copiedAccountId, setCopiedAccountId] = useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);
  const [uploadingPaymentId, setUploadingPaymentId] = useState<string | null>(
    null
  );
  const [paymentFeedback, setPaymentFeedback] = useState<
    Record<string, { type: "success" | "error"; message: string }>
  >({});
  const phoneInputRef = useRef<HTMLInputElement>(null);

  // Sinkronkan bila query ?code= berubah dan langsung fokus ke input 4 digit HP
  useEffect(() => {
    const paramCode = normalizeOrderCode(searchParams.get("code") || "");
    if (paramCode) {
      setOrderCode(paramCode);
      setTimeout(() => phoneInputRef.current?.focus(), 50);
    }
  }, [searchParams]);

  const summary = useMemo(
    () => (result ? computePublicOrderSummary(result) : null),
    [result]
  );

  const items = useMemo(
    () => (Array.isArray(result?.items) ? result.items : []),
    [result?.items]
  );
  const externals = useMemo(
    () => (Array.isArray(result?.external_costs) ? result.external_costs : []),
    [result?.external_costs]
  );
  const events = useMemo(
    () => (Array.isArray(result?.status_events) ? result.status_events : []),
    [result?.status_events]
  );
  const payments = useMemo(
    () => (Array.isArray(result?.payments) ? result.payments : []),
    [result?.payments]
  );
  const paymentReversals = useMemo(
    () =>
      Array.isArray(result?.payment_reversals) ? result.payment_reversals : [],
    [result?.payment_reversals]
  );
  const paymentSummary = useMemo(
    () =>
      summary
        ? computeOrderPaymentsSummary(
            summary.grandTotal,
            payments,
            paymentReversals
          )
        : null,
    [summary, payments, paymentReversals]
  );

  const orderedPayments = useMemo(() => {
    const rank = (status?: string | null) => {
      const s = (status || "").toLowerCase();
      if (s === "pending") return 0;
      if (s === "waiting_approval") return 1;
      if (s === "approved") return 2;
      return 3; // rejected / cancelled
    };
    return [...payments].sort(
      (a, b) => rank(a.approval_status) - rank(b.approval_status)
    );
  }, [payments]);

  const pendingPayments = useMemo(
    () =>
      payments.filter(
        (p) => (p.approval_status || "").toLowerCase() === "pending"
      ),
    [payments]
  );

  const itemReversalAdjustment = useMemo(
    () =>
      items.reduce((sum, it) => {
        const sub = Number(it.subtotal ?? it.qty * it.unit_price) || 0;
        return it.line_type === "reversal" || sub < 0 ? sum + sub : sum;
      }, 0),
    [items]
  );

  const handleCopyAccount = async (id: string, accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccountId(id);
      setTimeout(
        () => setCopiedAccountId((prev) => (prev === id ? null : prev)),
        1500
      );
    } catch {
      // Abaikan jika clipboard ditolak browser
    }
  };

  const handleUploadCustomerProof = async (
    paymentId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    const formatCheck = validatePaymentProofFormat({
      name: file.name,
      type: file.type,
    });
    if (!formatCheck.ok) {
      setPaymentFeedback((prev) => ({
        ...prev,
        [paymentId]: { type: "error", message: formatCheck.error },
      }));
      return;
    }

    setUploadingPaymentId(paymentId);
    setPaymentFeedback((prev) => {
      const next = { ...prev };
      delete next[paymentId];
      return next;
    });

    try {
      const preparedFile = await compressPaymentProofImage(file);
      const validation = validatePaymentProofFile({
        name: preparedFile.name,
        type: preparedFile.type,
        size: preparedFile.size,
      });
      if (!validation.ok) {
        setPaymentFeedback((prev) => ({
          ...prev,
          [paymentId]: { type: "error", message: validation.error },
        }));
        return;
      }

      const fd = new FormData();
      fd.append("file", preparedFile);
      const res = await fetch(
        `/api/public/order-payments/${encodeURIComponent(paymentId)}/image`,
        {
          method: "POST",
          body: fd,
        }
      );

      let payload: {
        success?: boolean;
        data?: OrderPaymentItem;
        error?: { message?: string } | string;
      } | null = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }

      if (!res.ok || !payload?.success || !payload.data) {
        const msg =
          typeof payload?.error === "string"
            ? payload.error
            : payload?.error?.message || "Gagal mengunggah bukti pembayaran.";
        setPaymentFeedback((prev) => ({
          ...prev,
          [paymentId]: { type: "error", message: msg },
        }));
        return;
      }

      const updated = payload.data;
      setResult((prev) => {
        if (!prev) return prev;
        const currentPayments = Array.isArray(prev.payments)
          ? prev.payments
          : [];
        return {
          ...prev,
          payments: currentPayments.map((item) =>
            item.id === paymentId
              ? {
                  ...item,
                  ...updated,
                  approval_status:
                    updated.approval_status || "waiting_approval",
                }
              : item
          ),
        };
      });
      setPaymentFeedback((prev) => ({
        ...prev,
        [paymentId]: {
          type: "success",
          message:
            "Bukti pembayaran berhasil dikirim. Admin akan segera memverifikasi.",
        },
      }));
    } catch {
      setPaymentFeedback((prev) => ({
        ...prev,
        [paymentId]: {
          type: "error",
          message: "Gagal terhubung ke server upload.",
        },
      }));
    } finally {
      setUploadingPaymentId(null);
    }
  };
  const groupedItems = useMemo(
    () =>
      groupLinesWithReversals(items, {
        getSignedAmount: (row) => row.qty,
        getTargetId: (row) => row.reverses_item_id,
      }),
    [items]
  );
  const groupedExternals = useMemo(
    () =>
      groupLinesWithReversals(externals, {
        getSignedAmount: (row) => row.price,
        getTargetId: (row) => row.reverses_line_id,
      }),
    [externals]
  );

  const rawPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "";
  const digitsOnly = rawPhone.replace(/[^0-9]/g, "");
  const cleanWaPhone = digitsOnly.startsWith("0")
    ? `62${digitsOnly.slice(1)}`
    : digitsOnly;

  const waHelpUrl = useMemo(() => {
    const codeText = result?.code || normalizeOrderCode(orderCode);
    const msg = codeText
      ? `Halo admin ${storeName}, saya ingin menanyakan status pesanan saya dengan kode *${codeText}*.`
      : `Halo admin ${storeName}, saya butuh bantuan untuk melacak pesanan saya.`;
    return `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(msg)}`;
  }, [result?.code, orderCode, storeName, cleanWaPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const normalized = normalizeOrderCode(orderCode);
    const cleanLast4 = sanitizePhoneLast4(phoneLast4);
    setOrderCode(normalized);
    setPhoneLast4(cleanLast4);
    setError(null);

    if (!isValidOrderCode(normalized)) {
      setError("Format kode order tidak valid. Contoh: FP-20261207-001.");
      return;
    }

    if (!isValidPhoneLast4(cleanLast4)) {
      setError("Masukkan tepat 4 digit terakhir nomor HP/WhatsApp Anda.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await trackPublicOrder(normalized, cleanLast4);
      if (!res.success || !res.data) {
        setResult(null);
        setError(res.error || "Order tidak ditemukan.");
        return;
      }
      setResult(res.data);
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setError(null);
    setPhoneLast4("");
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pb-20 dark:bg-slate-950">
      {/* Header Navigasi */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90 print:hidden">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Katalog</span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggleButton />
            <Link href="/" className="flex items-center gap-2">
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg shadow-2xs ring-1 ring-slate-200/80 dark:ring-slate-700">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/flypick-logo.png"
                  alt={storeName}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="hidden text-sm font-extrabold tracking-tight text-slate-900 sm:inline dark:text-white">
                {storeName}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-8 sm:px-6 print:hidden">
        {/* Hero Title */}
        <div className="text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Package className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Pelacakan Pesanan Real-Time</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Lacak Status Order Anda
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-slate-500 sm:text-sm dark:text-slate-400">
            Masukkan kode order dan 4 digit terakhir nomor HP/WhatsApp yang
            terdaftar untuk melihat progres pengiriman dan rincian tagihan.
          </p>
        </div>

        {/* Form Pencarian */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label
                htmlFor="track-order-code"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Kode Order <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <ClipboardList className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="track-order-code"
                  type="text"
                  required
                  value={orderCode}
                  onChange={(e) =>
                    setOrderCode(e.target.value.replace(/\s+/g, ""))
                  }
                  placeholder="Contoh: OM-20261204-7a94fa53"
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 font-mono text-sm font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="track-phone-last4"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                4 Digit Akhir No. HP <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={phoneInputRef}
                  id="track-phone-last4"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  required
                  value={phoneLast4}
                  onChange={(e) =>
                    setPhoneLast4(sanitizePhoneLast4(e.target.value))
                  }
                  placeholder="6789"
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 font-mono text-sm font-semibold tracking-widest text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-end sm:col-span-3">
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mencari...</span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>Lacak Order</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              Verifikasi 4 digit terakhir nomor HP menjaga privasi data pesanan
              Anda.
            </span>
          </div>
        </form>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <div className="space-y-1">
              <p className="font-semibold">Tidak dapat menampilkan order</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-5" aria-busy="true">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-6 w-44" />
                  <Skeleton className="h-3.5 w-60" />
                </div>
                <Skeleton className="h-8 w-32" />
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          </div>
        )}

        {/* Hasil Tracking */}
        {!isLoading && result && summary && (
          <div className="space-y-5">
            {/* Order Summary Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                      {result.code}
                    </h2>
                    <Badge variant="success" className="px-3 text-xs">
                      {result.current_status_name ||
                        result.status_name ||
                        result.current_status_code ||
                        result.status_code ||
                        "Diproses"}
                    </Badge>
                    {result.batch_title && (
                      <Badge variant="info" className="px-3 text-xs">
                        {result.batch_title}
                      </Badge>
                    )}
                    {result.is_voided && (
                      <Badge variant="danger" className="px-3 text-xs font-bold">
                        DIBATALKAN
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dibuat: {formatDateWIB(result.created_at)}
                    {result.updated_at && (
                      <> • Update terakhir: {formatDateWIB(result.updated_at)}</>
                    )}
                  </p>
                  {(result.customer_name_masked || result.customer_name) && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Customer:{" "}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {result.customer_name_masked || result.customer_name}
                      </span>
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  {payments.length > 0 && paymentSummary ? (
                    paymentSummary.remainingDue <= 0 ? (
                      <>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Status Tagihan
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 sm:justify-end">
                          <Badge
                            variant="success"
                            className="px-3 py-1 text-sm font-extrabold"
                          >
                            LUNAS
                          </Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Total Order: {formatIDR(summary.grandTotal)} • Sudah Dibayar:{" "}
                          {formatIDR(paymentSummary.totalApprovedPaid)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Sisa Tagihan (Perlu Dibayar)
                        </p>
                        <p className="mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                          {formatIDR(paymentSummary.remainingDue)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Total Order: {formatIDR(summary.grandTotal)} • Sudah Dibayar:{" "}
                          {formatIDR(paymentSummary.totalApprovedPaid)}
                        </p>
                      </>
                    )
                  ) : (
                    <>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Total Tagihan
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                        {formatIDR(summary.grandTotal)}
                      </p>
                      {externals.length === 0 && (
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Harga barang (belum termasuk ongkir)
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* Timeline Riwayat Status */}
            <OrderTimeline events={events} />

            {/* Daftar Item */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Receipt className="h-4 w-4 text-slate-500" />
                  <span>Rincian Item — Pembayaran 1 ({items.length})</span>
                </h3>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {formatIDR(summary.itemsTotal)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-2.5">Item</th>
                      <th className="px-4 py-2.5 text-right">Qty</th>
                      <th className="px-4 py-2.5 text-right">Harga Satuan</th>
                      <th className="px-5 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-5 py-6 text-center text-slate-500"
                        >
                          Tidak ada rincian item.
                        </td>
                      </tr>
                    ) : (
                      groupedItems.map((entry, idx) => {
                        const {
                          row: item,
                          isReversal,
                          isGroupedChild,
                          originalRowNumber,
                          reversedTotal: reversedQty,
                          targetLabel,
                        } = entry;
                        const sub =
                          Number(item.subtotal ?? item.qty * item.unit_price) ||
                          0;
                        const isFullyReversed =
                          !isReversal && reversedQty >= item.qty && reversedQty > 0;
                        const showTopBorder = idx > 0 && !isGroupedChild;
                        return (
                          <tr
                            key={item.id}
                            className={`${
                              showTopBorder
                                ? "border-t border-slate-100 dark:border-slate-800 "
                                : ""
                            }${
                              isReversal
                                ? "bg-amber-50/45 dark:bg-amber-950/20"
                                : ""
                            }`}
                          >
                            <td
                              className={
                                isGroupedChild
                                  ? "pr-5 pb-3 pt-1.5 pl-10"
                                  : "px-5 py-3"
                              }
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                {!isReversal && originalRowNumber && (
                                  <span className="font-mono text-[10px] font-semibold text-slate-400">
                                    #{originalRowNumber}
                                  </span>
                                )}
                                {isGroupedChild ? (
                                  <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                    ↳ Koreksi item
                                  </span>
                                ) : (
                                  <span
                                    className={`font-semibold ${
                                      isFullyReversed
                                        ? "text-slate-400 line-through dark:text-slate-500"
                                        : "text-slate-900 dark:text-slate-100"
                                    }`}
                                  >
                                    {item.name}
                                  </span>
                                )}
                                {isReversal && (
                                  <Badge
                                    variant="warning"
                                    className="text-[10px] font-bold"
                                  >
                                    KOREKSI
                                  </Badge>
                                )}
                                {!isReversal && reversedQty > 0 && (
                                  <span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900/50">
                                    {isFullyReversed
                                      ? "Dibatalkan"
                                      : `Dikoreksi ${reversedQty} pcs`}
                                  </span>
                                )}
                              </div>
                              {isReversal && !isGroupedChild && targetLabel && (
                                <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                  ↳ {targetLabel}
                                </p>
                              )}
                              {item.line_notes && (
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  {item.line_notes}
                                </p>
                              )}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-semibold ${
                                isReversal
                                  ? "text-red-600 dark:text-red-400"
                                  : ""
                              }`}
                            >
                              {item.qty}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {formatIDR(Number(item.unit_price) || 0)}
                            </td>
                            <td
                              className={`px-5 py-3 text-right font-semibold ${
                                sub < 0 ? "text-red-600 dark:text-red-400" : ""
                              }`}
                            >
                              {formatIDR(sub)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {items.length > 0 && (
                    <tfoot className="border-t border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-800/60 dark:text-white">
                      <tr>
                        <td className="px-5 py-3">Subtotal Harga Item</td>
                        <td className="px-4 py-3 text-right">
                          {items.reduce(
                            (sum, item) => sum + (Number(item.qty) || 0),
                            0
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-400">-</td>
                        <td className="px-5 py-3 text-right">
                          {formatIDR(summary.itemsTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>

            {/* Biaya External (tampil jika ada) */}
            {externals.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Ongkir &amp; Biaya Tambahan — Pembayaran 2 ({externals.length})
                  </h3>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {formatIDR(summary.externalsTotal)}
                  </span>
                </div>

                <ul className="text-xs">
                  {groupedExternals.map((entry, idx) => {
                    const {
                      row: ext,
                      isReversal,
                      isGroupedChild,
                      originalRowNumber,
                      targetLabel,
                    } = entry;
                    const showTopBorder = idx > 0 && !isGroupedChild;
                    return (
                      <li
                        key={ext.id}
                        className={`flex items-center justify-between gap-3 ${
                          isGroupedChild
                            ? "pr-5 pb-3 pt-1.5 pl-10"
                            : "px-5 py-3"
                        } ${
                          showTopBorder
                            ? "border-t border-slate-100 dark:border-slate-800"
                            : ""
                        } ${
                          isReversal
                            ? "bg-amber-50/45 dark:bg-amber-950/20"
                            : ""
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            {!isReversal && originalRowNumber && (
                              <span className="font-mono text-[10px] font-semibold text-slate-400">
                                #{originalRowNumber}
                              </span>
                            )}
                            {isGroupedChild ? (
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                ↳ Koreksi biaya
                              </span>
                            ) : (
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {ext.deskripsi}
                              </span>
                            )}
                            {isReversal && (
                              <Badge
                                variant="warning"
                                className="text-[10px] font-bold"
                              >
                                KOREKSI
                              </Badge>
                            )}
                          </div>
                          {isReversal && !isGroupedChild && targetLabel && (
                            <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              ↳ {targetLabel}
                            </p>
                          )}
                        </div>
                        <span
                          className={`font-semibold ${
                            ext.price < 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {formatIDR(Number(ext.price) || 0)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Ringkasan Total Keseluruhan */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                Ringkasan Pembayaran
              </h3>
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <dt>Pembayaran 1 — Harga Barang</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatIDR(summary.itemsTotal)}
                  </dd>
                </div>
                {itemReversalAdjustment < 0 && (
                  <div className="flex items-center justify-between text-[11px] text-amber-700 dark:text-amber-300">
                    <dt>Sudah termasuk penyesuaian / item dibatalkan</dt>
                    <dd className="font-semibold">
                      {formatIDR(itemReversalAdjustment)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <dt>Pembayaran 2 — Ongkir China–Indonesia &amp; Tambahan</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {externals.length > 0 ? (
                      formatIDR(summary.externalsTotal)
                    ) : (
                      <span className="font-normal italic text-slate-400">
                        Menunggu info ongkir
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                  <dt>Total Keseluruhan Tagihan</dt>
                  <dd>{formatIDR(summary.grandTotal)}</dd>
                </div>
              </dl>
            </section>

            {/* Status Tagihan Pembayaran & Refund */}
            {(payments.length > 0 || paymentReversals.length > 0) &&
              paymentSummary && (
                <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <CreditCard className="h-4 w-4 text-slate-500" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Status Pembayaran &amp; Tagihan
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/25">
                      <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                        Sudah Dibayar (Lunas)
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-emerald-900 dark:text-white">
                        {formatIDR(paymentSummary.totalApprovedPaid)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Sisa Tagihan
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatIDR(paymentSummary.remainingDue)}
                      </p>
                    </div>
                    {paymentSummary.totalRefunded > 0 && (
                      <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:col-span-1 dark:border-amber-900/50 dark:bg-amber-950/25">
                        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          Dana Dikembalikan (Refund)
                        </p>
                        <p className="mt-0.5 text-sm font-extrabold text-amber-900 dark:text-white">
                          {formatIDR(paymentSummary.totalRefunded)}
                        </p>
                      </div>
                    )}
                  </div>

                  {pendingPayments.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-3.5 text-xs text-indigo-950 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-100">
                      <p className="font-bold">
                        Nominal yang perlu ditransfer sekarang:
                      </p>
                      <div className="mt-1.5 space-y-1">
                        {pendingPayments.map((pp) => (
                          <div
                            key={`pending-callout-${pp.id}`}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>
                              • {pp.payment_type_label || "Tagihan Aktif"}
                            </span>
                            <span className="font-mono text-sm font-extrabold">
                              {formatIDR(pp.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {orderedPayments.length > 0 && (
                    <ul className="space-y-2.5">
                      {orderedPayments.map((pay) => {
                        const badge = resolvePaymentApprovalBadge(
                          pay.approval_status
                        );
                        const statusLower = (
                          pay.approval_status || ""
                        ).toLowerCase();
                        const isInactive =
                          statusLower === "rejected" ||
                          statusLower === "cancelled";
                        return (
                          <li
                            key={pay.id}
                            className={`space-y-2 rounded-xl border p-3.5 ${
                              isInactive
                                ? "border-slate-200/80 bg-slate-50/60 opacity-65 dark:border-slate-800/70 dark:bg-slate-900/40"
                                : "border-slate-200 dark:border-slate-800"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={badge.tone}>{badge.label}</Badge>
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {pay.payment_type_label || "Tagihan Pembayaran"}
                                </span>
                                {isInactive && (
                                  <span className="text-[10px] font-medium text-slate-500">
                                    (Tidak perlu ditransfer)
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-sm font-extrabold ${
                                  isInactive
                                    ? "text-slate-400 line-through dark:text-slate-500"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {formatIDR(pay.amount)}
                              </span>
                            </div>

                            {(pay.bank_code ||
                              pay.bank_name ||
                              pay.account_number) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-800/60">
                                <div className="text-slate-600 dark:text-slate-300">
                                  Transfer ke{" "}
                                  <strong className="text-slate-900 dark:text-slate-100">
                                    {pay.bank_code || pay.bank_name || "Bank"}{" "}
                                    <span className="font-mono">
                                      {pay.account_number || ""}
                                    </span>
                                  </strong>
                                  {pay.account_name
                                    ? ` a.n. ${pay.account_name}`
                                    : ""}
                                </div>
                                {pay.account_number && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyAccount(
                                        pay.id,
                                        pay.account_number || ""
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  >
                                    {copiedAccountId === pay.id ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    <span>
                                      {copiedAccountId === pay.id
                                        ? "Tersalin"
                                        : "Salin Rekening"}
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {pay.created_at
                                  ? formatDateWIB(pay.created_at)
                                  : ""}
                                {pay.approval_note
                                  ? ` • ${pay.approval_note}`
                                  : ""}
                              </span>
                              {pay.image_url && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewProofUrl(pay.image_url || null)
                                  }
                                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  <span>Lihat Bukti Bayar</span>
                                </button>
                              )}
                            </div>

                            {canUploadCustomerPaymentProof(pay.approval_status) && (
                              <div className="space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                    Transfer sesuai nominal di atas lalu unggah
                                    bukti transfer (.jpg, .png, .webp, maks 5 MB).
                                  </p>
                                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
                                    {uploadingPaymentId === pay.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Upload className="h-3.5 w-3.5" />
                                    )}
                                    <span>
                                      {uploadingPaymentId === pay.id
                                        ? "Mengunggah..."
                                        : "Upload Bukti Transfer"}
                                    </span>
                                    <input
                                      type="file"
                                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                      className="hidden"
                                      disabled={uploadingPaymentId === pay.id}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        e.target.value = "";
                                        handleUploadCustomerProof(pay.id, file);
                                      }}
                                    />
                                  </label>
                                </div>
                              </div>
                            )}

                            {paymentFeedback[pay.id] && (
                              <p
                                className={`text-[11px] font-medium ${
                                  paymentFeedback[pay.id].type === "error"
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-emerald-700 dark:text-emerald-400"
                                }`}
                              >
                                {paymentFeedback[pay.id].message}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {paymentReversals.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <p className="text-[11px] font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                        Riwayat Pengembalian Dana / Refund (
                        {paymentReversals.length})
                      </p>
                      <ul className="space-y-2">
                        {paymentReversals.map((rev) => (
                          <li
                            key={rev.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 text-xs dark:border-amber-900/40 dark:bg-amber-950/20"
                          >
                            <div>
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                Refund {formatIDR(rev.amount)}
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                Ke {rev.bank_code || rev.bank_name || "Bank"}{" "}
                                <span className="font-mono font-semibold">
                                  {rev.bank_account_number}
                                </span>{" "}
                                ({rev.bank_account_name})
                              </p>
                              {rev.note && (
                                <p className="mt-0.5 text-[11px] italic text-slate-500 dark:text-slate-400">
                                  {rev.note}
                                </p>
                              )}
                            </div>
                            {rev.url_image && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewProofUrl(rev.url_image || null)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                <span>Bukti Refund</span>
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

            {/* Bantuan WhatsApp & Lacak Order Lain */}
            <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row dark:border-slate-800 dark:bg-slate-900">
              <div className="text-center sm:text-left">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Ada pertanyaan mengenai pesanan ini?
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Hubungi admin kami via WhatsApp dengan kode order otomatis
                  terlampir.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Cek Order Lain</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <a
                  href={waHelpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Tanya Admin di WA</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Panduan Ringkas saat belum ada hasil */}
        {!isLoading && !result && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <ClipboardList className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                1. Siapkan Kode Order
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Kode order diberikan oleh admin saat pesanan Anda dicatat (mis.{" "}
                <span className="font-mono">FP-20261207-001</span>).
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Phone className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                2. Verifikasi 4 Digit HP
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Masukkan 4 angka terakhir nomor WhatsApp yang Anda gunakan saat
                memesan.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                3. Pantau Progres Live
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Lihat riwayat perpindahan status, catatan pengiriman, dan total
                tagihan kapan saja.
              </p>
            </div>
          </div>
        )}

        <div className="pt-2 text-center text-xs text-slate-400 dark:text-slate-500">
          <Link
            href="/tnc"
            className="font-medium underline underline-offset-4 hover:text-slate-700 dark:hover:text-slate-300"
          >
            Lihat Syarat &amp; Ketentuan Layanan
          </Link>
        </div>
      </main>

      {result && summary && (
        <OrderInvoicePrintView
          storeName={storeName}
          orderCode={result.code}
          createdAt={result.created_at}
          statusLabel={
            result.current_status_name ||
            result.status_name ||
            result.current_status_code ||
            result.status_code ||
            "Diproses"
          }
          batchTitle={result.batch_title}
          customerName={result.customer_name || result.customer_name_masked}
          isVoided={Boolean(result.is_voided)}
          items={items}
          externals={externals}
          itemsTotal={summary.itemsTotal}
          externalsTotal={summary.externalsTotal}
          grandTotal={summary.grandTotal}
          payments={payments}
          reversals={paymentReversals}
        />
      )}

      {previewProofUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Bukti Pembayaran / Refund
              </span>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewProofUrl}
              alt="Bukti pembayaran"
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
