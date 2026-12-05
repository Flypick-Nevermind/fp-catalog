"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderListResponse,
  OrderOut,
  listOrdersAction,
} from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import { AdminUserItem } from "@/app/actions/users";
import { formatIDR } from "@/lib/utils";

interface AdminOrdersManagerProps {
  initialData: OrderListResponse;
  initialError?: string | null;
  statuses: OrderStatusItem[];
  adminUsers: AdminUserItem[];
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

export default function AdminOrdersManager({
  initialData,
  initialError = null,
  statuses,
  adminUsers,
  isSuperAdmin,
}: AdminOrdersManagerProps) {
  const [data, setData] = useState<OrderListResponse>(initialData);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [picFilter, setPicFilter] = useState("");
  const [voidedFilter, setVoidedFilter] = useState("false");
  const [isPending, startTransition] = useTransition();

  const fetchPage = (
    nextPage: number,
    overrides?: {
      q?: string;
      status?: string;
      pic_id?: string;
      voided?: string;
    }
  ) => {
    const q = overrides?.q !== undefined ? overrides.q : searchQuery;
    const status =
      overrides?.status !== undefined ? overrides.status : statusFilter;
    const pic_id =
      overrides?.pic_id !== undefined ? overrides.pic_id : picFilter;
    const voided =
      overrides?.voided !== undefined ? overrides.voided : voidedFilter;

    startTransition(async () => {
      const res = await listOrdersAction({
        q,
        status: status || undefined,
        pic_id: pic_id || undefined,
        voided: voided === "all" ? undefined : voided,
        page: nextPage,
        per_page: data.per_page || 20,
      });

      if (!res.success || !res.data) {
        toast.error(res.error || "Gagal memuat daftar order.");
        return;
      }

      setData(res.data);
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPage(1);
  };

  const totalPages = Math.max(
    1,
    Math.ceil((data.total || 0) / (data.per_page || 20))
  );

  const resolveStatusLabel = (order: OrderOut) => {
    if (order.status_name) return order.status_name;
    const code = order.status_code || order.current_status || order.status;
    if (!code) return "-";
    const found = statuses.find((s) => s.code === code || s.id === code);
    return found ? found.name : code;
  };

  return (
    <div className="space-y-5">
      {/* Header Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Daftar Order Manual
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total {data.total} order tercatat
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchPage(data.page)}
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          <Link
            href="/admin/orders/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Buat Order Baru</span>
          </Link>
        </div>
      </div>

      {initialError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {initialError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
        >
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode order, nama, atau telepon..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                const val = e.target.value;
                setStatusFilter(val);
                fetchPage(1, { status: val });
              }}
              aria-label="Filter status order"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Semua Status</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {isSuperAdmin && (
            <div className="lg:col-span-2">
              <select
                value={picFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setPicFilter(val);
                  fetchPage(1, { pic_id: val });
                }}
                aria-label="Filter PIC"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="">Semua PIC</option>
                {adminUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={isSuperAdmin ? "lg:col-span-2" : "lg:col-span-3"}>
            <select
              value={voidedFilter}
              onChange={(e) => {
                const val = e.target.value;
                setVoidedFilter(val);
                fetchPage(1, { voided: val });
              }}
              aria-label="Filter status void"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="false">Hanya Aktif</option>
              <option value="true">Hanya Voided</option>
              <option value="all">Semua (Aktif + Void)</option>
            </select>
          </div>

          <div className={isSuperAdmin ? "lg:col-span-1" : "lg:col-span-2"}>
            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              Cari
            </button>
          </div>
        </form>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">PIC</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800" aria-busy={isPending}>
              {isPending ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-3.5">
                      <div className="h-4 w-28 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                    </td>
                    <td className="px-4 py-3.5 space-y-1.5">
                      <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-5 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="ml-auto h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="ml-auto h-7 w-16 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
                    </td>
                  </tr>
                ))
              ) : data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-xs text-slate-500"
                  >
                    Tidak ada order yang sesuai filter.
                  </td>
                </tr>
              ) : (
                data.items.map((order) => (
                  <tr
                    key={order.id}
                    className={`transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      order.is_voided ? "opacity-60" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="hover:underline"
                        >
                          {order.code}
                        </Link>
                        {order.is_voided && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 font-sans text-[10px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            VOID
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {order.customer_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {order.customer_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {order.pic_name || order.pic_email || "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {resolveStatusLabel(order)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatIDR(order.total_amount || 0)}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {formatDate(order.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Detail</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span>
              Halaman {data.page} dari {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.page <= 1 || isPending}
                onClick={() => fetchPage(data.page - 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={data.page >= totalPages || isPending}
                onClick={() => fetchPage(data.page + 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
