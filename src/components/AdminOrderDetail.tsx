"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  User,
} from "lucide-react";
import { OrderOut } from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import { formatIDR } from "@/lib/utils";

interface AdminOrderDetailProps {
  order: OrderOut;
  statuses: OrderStatusItem[];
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
  order,
  statuses,
}: AdminOrderDetailProps) {
  const items = order.items || [];
  const externals = order.external_costs || [];
  const events = order.status_events || [];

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
      </div>

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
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
              {formatIDR(order.total_amount || itemsTotal + externalsTotal)}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3 dark:border-slate-800">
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
      </div>

      {/* Items Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Line Item ({items.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Harga Satuan</th>
                <th className="px-4 py-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    Tidak ada data item.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isReversal =
                    item.line_type === "reversal" || item.qty < 0;
                  const sub = item.subtotal ?? item.qty * item.unit_price;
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
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* External Costs */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Biaya External ({externals.length})
          </h2>
        </div>
        {externals.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-slate-500">
            Tidak ada biaya external.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {externals.map((ext) => {
              const isReversal =
                ext.line_type === "reversal" || ext.price < 0;
              return (
                <li
                  key={ext.id}
                  className={`flex items-center justify-between px-5 py-3 ${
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
                  <span
                    className={`font-semibold ${
                      ext.price < 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {formatIDR(ext.price)}
                  </span>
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
    </div>
  );
}
