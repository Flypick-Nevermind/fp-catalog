"use client";

import React from "react";
import {
  computeOrderPaymentsSummary,
  type OrderPaymentItem,
  type OrderPaymentReversalItem,
  resolvePaymentApprovalBadge,
} from "@/lib/payment-utils";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface InvoiceItemRow {
  id: string;
  name: string;
  qty: number;
  unit_price: number;
  subtotal?: number;
  line_type?: string;
}

interface InvoiceExternalRow {
  id: string;
  deskripsi: string;
  price: number;
  line_type?: string;
}

interface OrderInvoicePrintViewProps {
  storeName?: string;
  orderCode: string;
  createdAt: string;
  statusLabel: string;
  batchTitle?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  isVoided?: boolean;
  items: InvoiceItemRow[];
  externals: InvoiceExternalRow[];
  itemsTotal: number;
  externalsTotal: number;
  grandTotal: number;
  payments?: OrderPaymentItem[];
  reversals?: OrderPaymentReversalItem[];
}

export default function OrderInvoicePrintView({
  storeName = "FLYPICK",
  orderCode,
  createdAt,
  statusLabel,
  batchTitle,
  customerName,
  customerPhone,
  isVoided = false,
  items,
  externals,
  itemsTotal,
  externalsTotal,
  grandTotal,
  payments = [],
  reversals = [],
}: OrderInvoicePrintViewProps) {
  const paySummary = computeOrderPaymentsSummary(
    grandTotal,
    payments,
    reversals
  );
  const hasPaymentsOrRefunds = payments.length > 0 || reversals.length > 0;
  const isFullyPaid =
    hasPaymentsOrRefunds &&
    grandTotal > 0 &&
    paySummary.totalApprovedPaid > 0 &&
    paySummary.remainingDue === 0;

  return (
    <section className="hidden print:block print-invoice-root bg-white text-slate-900">
      {/* Brand Accent Top Bar */}
      <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#2323FF] to-[#00B8D9]" />

      {/* Header Invoice */}
      <div className="mt-4 flex items-start justify-between gap-6 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/flypick-logo.png"
            alt={storeName}
            className="h-14 w-14 rounded-2xl object-cover ring-1 ring-slate-200"
          />
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#2323FF] uppercase">
              Official Order Invoice
            </p>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              {storeName}
            </h1>
            <p className="print-muted text-[11px] text-slate-500">
              Jasa Titip &amp; Pengiriman China–Indonesia
            </p>
          </div>
        </div>

        <div className="text-right">
          <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
            {orderCode}
          </span>
          <p className="print-muted mt-1.5 text-[11px] text-slate-600">
            Tanggal Order: <strong>{formatDateWIB(createdAt)}</strong>
          </p>
          <div className="mt-1.5 flex items-center justify-end gap-1.5">
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                isVoided
                  ? "bg-red-100 text-red-700"
                  : isFullyPaid
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-800"
              }`}
            >
              {isVoided ? "VOIDED" : statusLabel}
            </span>
            {hasPaymentsOrRefunds && !isVoided && (
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  isFullyPaid
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {isFullyPaid ? "LUNAS" : "BELUM LUNAS"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Info Customer & Detail PO */}
      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="print-muted text-[10px] font-bold tracking-wider text-slate-500 uppercase">
            Ditagihkan Kepada
          </p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {customerName || "-"}
          </p>
          {customerPhone && (
            <p className="print-muted mt-0.5 font-mono text-[11px] text-slate-600">
              {customerPhone}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-right">
          <p className="print-muted text-[10px] font-bold tracking-wider text-slate-500 uppercase">
            Informasi Batch &amp; Tagihan
          </p>
          <p className="mt-1 text-xs font-bold text-slate-900">
            {batchTitle || "Order Reguler"}
          </p>
          <p className="print-muted mt-0.5 text-[11px] text-slate-600">
            Total Item: {items.reduce((s, i) => s + (Number(i.qty) || 0), 0)}{" "}
            pcs
          </p>
        </div>
      </div>

      {/* Tabel Barang (Pembayaran 1) */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wide text-slate-800 uppercase">
            Pembayaran 1 — Rincian Barang
          </h2>
          <span className="text-xs font-bold text-slate-900">
            {formatIDR(itemsTotal)}
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-left text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Nama Item</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Harga Satuan</th>
                <th className="px-3 py-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const subtotal =
                  Number(item.subtotal ?? item.qty * item.unit_price) || 0;
                const isRev = item.line_type === "reversal" || item.qty < 0;
                return (
                  <tr
                    key={item.id}
                    className={`border-t border-slate-200 ${
                      isRev
                        ? "bg-amber-50/70"
                        : idx % 2 === 1
                          ? "bg-slate-50/50"
                          : "bg-white"
                    }`}
                  >
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900">
                        {item.name}
                      </span>
                      {isRev && (
                        <span className="ml-1.5 rounded bg-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-900 uppercase">
                          Koreksi
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {item.qty}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">
                      {formatIDR(item.unit_price)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        subtotal < 0 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {formatIDR(subtotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabel Biaya External (Pembayaran 2) */}
      {externals.length > 0 && (
        <div className="mt-5 break-inside-avoid">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-extrabold tracking-wide text-slate-800 uppercase">
              Pembayaran 2 — Ongkir China–Indonesia &amp; Biaya Tambahan
            </h2>
            <span className="text-xs font-bold text-slate-900">
              {formatIDR(externalsTotal)}
            </span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-left text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                  <th className="px-3 py-2">Deskripsi</th>
                  <th className="px-3 py-2 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody>
                {externals.map((ext, idx) => {
                  const isRev = ext.line_type === "reversal" || ext.price < 0;
                  return (
                    <tr
                      key={ext.id}
                      className={`border-t border-slate-200 ${
                        isRev
                          ? "bg-amber-50/70"
                          : idx % 2 === 1
                            ? "bg-slate-50/50"
                            : "bg-white"
                      }`}
                    >
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {ext.deskripsi}
                        {isRev && (
                          <span className="ml-1.5 rounded bg-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-900 uppercase">
                            Koreksi
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-bold ${
                          ext.price < 0 ? "text-red-600" : "text-slate-900"
                        }`}
                      >
                        {formatIDR(ext.price)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ringkasan Total & Status Pembayaran */}
      <div className="mt-5 grid grid-cols-12 gap-4 break-inside-avoid">
        <div className="col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-[11px]">
          <div>
            <p className="print-muted text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Status Penyelesaian
            </p>
            <p
              className={`mt-1 text-sm font-extrabold ${
                isVoided
                  ? "text-red-600"
                  : isFullyPaid
                    ? "text-emerald-700"
                    : "text-amber-700"
              }`}
            >
              {isVoided
                ? "Order Dibatalkan (Void)"
                : isFullyPaid
                  ? "Pembayaran Lunas"
                  : hasPaymentsOrRefunds
                    ? `Sisa ${formatIDR(paySummary.remainingDue)}`
                    : "Menunggu Pembayaran"}
            </p>
          </div>
          <p className="print-muted mt-3 text-[10px] leading-relaxed text-slate-500">
            Simpan invoice ini sebagai bukti rincian pesanan Anda. Hubungi admin{" "}
            {storeName} jika ada pertanyaan terkait tagihan atau pengiriman.
          </p>
        </div>

        <div className="col-span-7 rounded-xl border border-slate-200 p-3.5 text-xs">
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="print-muted text-slate-600">
                Subtotal Barang (Pembayaran 1)
              </span>
              <span className="font-semibold text-slate-900">
                {formatIDR(itemsTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="print-muted text-slate-600">
                Ongkir &amp; Tambahan (Pembayaran 2)
              </span>
              <span className="font-semibold text-slate-900">
                {externals.length > 0
                  ? formatIDR(externalsTotal)
                  : "Belum diinput"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-slate-900">
              <span>Total Tagihan</span>
              <span>{formatIDR(grandTotal)}</span>
            </div>
            {hasPaymentsOrRefunds && (
              <>
                <div className="flex justify-between pt-1 text-emerald-700">
                  <span>Sudah Dibayar (Disetujui)</span>
                  <span className="font-bold">
                    {formatIDR(paySummary.totalApprovedPaid)}
                  </span>
                </div>
                {paySummary.totalRefunded > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Dana Dikembalikan (Refund)</span>
                    <span className="font-bold">
                      {formatIDR(paySummary.totalRefunded)}
                    </span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-900 px-3 py-2 text-sm font-extrabold text-white">
                  <span>Sisa Tagihan</span>
                  <span>{formatIDR(paySummary.remainingDue)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Riwayat Pembayaran */}
      {payments.length > 0 && (
        <div className="mt-5 break-inside-avoid">
          <h2 className="mb-2 text-xs font-extrabold tracking-wide text-slate-800 uppercase">
            Riwayat Tagihan &amp; Pembayaran
          </h2>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-left text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                  <th className="px-3 py-2">Tipe Tagihan</th>
                  <th className="px-3 py-2">Rekening Tujuan</th>
                  <th className="px-3 py-2 text-right">Nominal</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p, idx) => {
                  const badge = resolvePaymentApprovalBadge(p.approval_status);
                  const bankStr = [
                    p.bank_code || p.bank_name,
                    p.account_number,
                  ]
                    .filter(Boolean)
                    .join(" ");
                  const pillStyle =
                    badge.normalized === "approve"
                      ? "bg-emerald-100 text-emerald-800"
                      : badge.normalized === "waiting_approval"
                        ? "bg-indigo-100 text-indigo-800"
                        : badge.normalized === "waiting_payment"
                          ? "bg-amber-100 text-amber-800"
                          : badge.normalized === "reject"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-700";

                  return (
                    <tr
                      key={p.id}
                      className={`border-t border-slate-200 ${
                        idx % 2 === 1 ? "bg-slate-50/50" : "bg-white"
                      }`}
                    >
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {p.payment_type_label || "Tagihan"}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {bankStr || "-"}
                        {p.account_name ? ` (a.n. ${p.account_name})` : ""}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900">
                        {formatIDR(p.amount)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${pillStyle}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Riwayat Refund */}
      {reversals.length > 0 && (
        <div className="mt-4 break-inside-avoid">
          <h2 className="mb-2 text-xs font-extrabold tracking-wide text-amber-800 uppercase">
            Riwayat Pengembalian Dana (Refund)
          </h2>
          <div className="overflow-hidden rounded-xl border border-amber-200">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-amber-50 text-left text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                  <th className="px-3 py-2">Tujuan Rekening</th>
                  <th className="px-3 py-2">Catatan</th>
                  <th className="px-3 py-2 text-right">Nominal Refund</th>
                </tr>
              </thead>
              <tbody>
                {reversals.map((r) => (
                  <tr
                    key={r.id}
                    className="border-t border-amber-200 bg-white"
                  >
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {r.bank_code || r.bank_name || "Bank"}{" "}
                      {r.bank_account_number} ({r.bank_account_name})
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {r.note || "-"}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-amber-800">
                      {formatIDR(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-3 text-[10px] text-slate-500">
        <span>{storeName} — Invoice Pesanan Resmi</span>
        <span>Dokumen ini sah dan dicetak otomatis oleh sistem.</span>
      </div>
    </section>
  );
}
