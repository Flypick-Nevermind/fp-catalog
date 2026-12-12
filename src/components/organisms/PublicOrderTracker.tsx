"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MessageCircle,
  Package,
  Phone,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import OrderTimeline from "@/components/molecules/OrderTimeline";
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
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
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

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-8 sm:px-6">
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
                  {(result.customer_name_masked ||
                    result.customer_name ||
                    result.pic_name) && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {(result.customer_name_masked || result.customer_name) && (
                        <>
                          Customer:{" "}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {result.customer_name_masked ||
                              result.customer_name}
                          </span>
                        </>
                      )}
                      {result.pic_name && (
                        <>
                          {(result.customer_name_masked ||
                            result.customer_name) &&
                            " • "}
                          PIC:{" "}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {result.pic_name}
                          </span>
                        </>
                      )}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Total Tagihan
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                    {formatIDR(summary.grandTotal)}
                  </p>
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
                  <span>Rincian Item ({items.length})</span>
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
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      items.map((item) => {
                        const isReversal =
                          item.line_type === "reversal" || item.qty < 0;
                        const sub =
                          Number(item.subtotal ?? item.qty * item.unit_price) ||
                          0;
                        return (
                          <tr
                            key={item.id}
                            className={
                              isReversal
                                ? "bg-amber-50/50 dark:bg-amber-950/20"
                                : undefined
                            }
                          >
                            <td className="px-5 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.name}
                                </span>
                                {isReversal && (
                                  <Badge
                                    variant="warning"
                                    className="text-[10px] font-bold"
                                  >
                                    KOREKSI
                                  </Badge>
                                )}
                              </div>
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
                </table>
              </div>
            </section>

            {/* Biaya External (tampil jika ada) */}
            {externals.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Biaya Tambahan / Ongkir ({externals.length})
                  </h3>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {formatIDR(summary.externalsTotal)}
                  </span>
                </div>

                <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {externals.map((ext) => {
                    const isReversal =
                      ext.line_type === "reversal" || ext.price < 0;
                    return (
                      <li
                        key={ext.id}
                        className={`flex items-center justify-between gap-3 px-5 py-3 ${
                          isReversal
                            ? "bg-amber-50/50 dark:bg-amber-950/20"
                            : ""
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {ext.deskripsi}
                          </span>
                          {isReversal && (
                            <Badge
                              variant="warning"
                              className="text-[10px] font-bold"
                            >
                              KOREKSI
                            </Badge>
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
    </div>
  );
}
