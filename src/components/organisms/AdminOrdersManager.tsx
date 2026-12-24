"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Link2,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderListResponse,
  OrderOut,
  listOrdersAction,
} from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import { listPoBatchOrdersAction } from "@/app/actions/po-batches";
import { AdminUserItem } from "@/app/actions/users";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import { resolveOrderStatusLabel } from "@/lib/order-utils";
import { formatBatchEndDateID, type PoBatchOut } from "@/lib/po-batch";
import { buildTrackOrderUrl } from "@/lib/public-orders";
import { formatDateWIB, formatIDR } from "@/lib/utils";

/**
 * Format waktu update terakhir order, atau "-" jika kosong atau sama dengan waktu pembuatan.
 */
function formatOrderLastUpdated(order: OrderOut): string {
  const lastUpdated = order.status_updated_at || order.updated_at;
  if (!lastUpdated) return "-";

  const createdMs = Date.parse(order.created_at);
  const updatedMs = Date.parse(lastUpdated);
  const isSameAsCreated =
    lastUpdated === order.created_at ||
    (!Number.isNaN(createdMs) &&
      !Number.isNaN(updatedMs) &&
      createdMs === updatedMs);

  return isSameAsCreated ? "-" : formatDateWIB(lastUpdated);
}

interface AdminOrdersManagerProps {
  initialData: OrderListResponse;
  initialError?: string | null;
  statuses: OrderStatusItem[];
  adminUsers: AdminUserItem[];
  poBatches?: PoBatchOut[];
  initialBatchId?: string;
  isSuperAdmin: boolean;
}

export default function AdminOrdersManager({
  initialData,
  initialError = null,
  statuses,
  adminUsers,
  poBatches = [],
  initialBatchId = "",
  isSuperAdmin,
}: AdminOrdersManagerProps) {
  const [data, setData] = useState<OrderListResponse>(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [picFilter, setPicFilter] = useState("");
  const [voidedFilter, setVoidedFilter] = useState("active");
  const [batchFilter, setBatchFilter] = useState(initialBatchId);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const handleCopyTrackLink = async (order: OrderOut) => {
    const url = buildTrackOrderUrl(
      order.code,
      typeof window !== "undefined" ? window.location.origin : ""
    );
    try {
      await navigator.clipboard.writeText(url);
      setCopiedOrderId(order.id);
      toast.success(`Link tracking ${order.code} disalin.`);
      setTimeout(
        () => setCopiedOrderId((prev) => (prev === order.id ? null : prev)),
        1500
      );
    } catch {
      toast.error("Gagal menyalin link tracking.");
    }
  };

  const selectedBatch =
    poBatches.find((b) => b.id === batchFilter) || null;

  const fetchPage = async (
    nextPage: number,
    overrides?: {
      q?: string;
      status?: string;
      pic_id?: string;
      voided?: string;
      batch_id?: string;
    }
  ) => {
    const q = overrides?.q !== undefined ? overrides.q : searchQuery;
    const status =
      overrides?.status !== undefined ? overrides.status : statusFilter;
    const pic_id =
      overrides?.pic_id !== undefined ? overrides.pic_id : picFilter;
    const voided =
      overrides?.voided !== undefined ? overrides.voided : voidedFilter;
    const batch_id =
      overrides?.batch_id !== undefined ? overrides.batch_id : batchFilter;

    const reqId = ++requestIdRef.current;
    setIsLoading(true);

    try {
      const targetPage = Math.max(1, Math.trunc(nextPage));
      const perPage = data.per_page || 20;

      if (batch_id) {
        const allBatchOrders: OrderOut[] = [];
        let bPage = 1;
        let bTotal = Infinity;
        while (allBatchOrders.length < bTotal) {
          const bRes = await listPoBatchOrdersAction(batch_id, {
            page: bPage,
            per_page: 100,
          });
          if (reqId !== requestIdRef.current) return;
          if (!bRes.success || !bRes.data) {
            const msg = bRes.error || "Gagal memuat order untuk PO batch ini.";
            setError(msg);
            toast.error(msg);
            return;
          }
          const chunk = bRes.data.items || [];
          allBatchOrders.push(...chunk);
          bTotal = bRes.data.total ?? chunk.length;
          if (chunk.length === 0 || chunk.length < 100) break;
          bPage += 1;
        }

        const qLower = q.trim().toLowerCase();
        const filtered = allBatchOrders.filter((ord) => {
          if (voided === "active" && ord.is_voided) return false;
          if (voided === "voided" && !ord.is_voided) return false;
          if (status) {
            const targetStatus = status.trim().toLowerCase();
            const matchedStatusObj = statuses.find(
              (s) => s.code.trim().toLowerCase() === targetStatus
            );
            const ordCode = (
              ord.current_status_code ||
              ord.status_code ||
              ""
            )
              .trim()
              .toLowerCase();
            const ordName = (
              ord.current_status_name ||
              ord.status_name ||
              ""
            )
              .trim()
              .toLowerCase();

            const codeMatch = ordCode !== "" && ordCode === targetStatus;
            const nameMatch =
              Boolean(matchedStatusObj) &&
              ordName !== "" &&
              ordName === matchedStatusObj!.name.trim().toLowerCase();

            if (!codeMatch && !nameMatch) return false;
          }
          if (pic_id && ord.pic_id !== pic_id) return false;
          if (qLower) {
            const matches = [ord.code, ord.customer_name, ord.customer_phone]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(qLower));
            if (!matches) return false;
          }
          return true;
        });

        const totalFiltered = filtered.length;
        const maxPage = Math.max(1, Math.ceil(totalFiltered / perPage));
        const safePage = Math.min(targetPage, maxPage);
        const start = (safePage - 1) * perPage;

        setError(null);
        setData({
          items: filtered.slice(start, start + perPage),
          total: totalFiltered,
          page: safePage,
          per_page: perPage,
        });
        return;
      }

      const runFetch = (pageNum: number) =>
        listOrdersAction({
          q,
          status: status || undefined,
          pic_id: pic_id || undefined,
          voided: voided === "all" ? undefined : voided,
          page: pageNum,
          per_page: perPage,
        });

      let res = await runFetch(targetPage);

      if (reqId !== requestIdRef.current) return;

      // Jika halaman aktif menjadi kosong karena total berkurang (mis. order di-void),
      // otomatis muat ulang halaman terakhir yang masih berisi data.
      if (
        res.success &&
        res.data &&
        res.data.items.length === 0 &&
        res.data.total > 0
      ) {
        const lastValidPage = Math.max(
          1,
          Math.ceil(res.data.total / (res.data.per_page || perPage))
        );
        if (targetPage > lastValidPage) {
          res = await runFetch(lastValidPage);
          if (reqId !== requestIdRef.current) return;
        }
      }

      if (!res.success || !res.data) {
        const msg = res.error || "Gagal memuat daftar order.";
        setError(msg);
        toast.error(msg);
        return;
      }

      setError(null);
      setData(res.data);
    } catch {
      if (reqId !== requestIdRef.current) return;
      const msg = "Gagal terhubung ke server.";
      setError(msg);
      toast.error(msg);
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    void fetchPage(1);
  };

  const totalPages = Math.max(
    1,
    Math.ceil((data.total || 0) / (data.per_page || 20))
  );

  const resolvePicLabel = (order: OrderOut) => {
    if (order.pic_name) return order.pic_name;
    if (order.pic_email) return order.pic_email;
    if (order.pic_id) {
      const found = adminUsers.find((u) => u.id === order.pic_id);
      if (found) return found.display_name || found.email;
    }
    return "-";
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
            onClick={() => void fetchPage(data.page)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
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

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {/* Filter PO Batch */}
        {poBatches.length > 0 && (
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <CalendarClock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Filter PO Batch:</span>
              </span>
              <select
                value={batchFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setBatchFilter(val);
                  void fetchPage(1, { batch_id: val });
                }}
                aria-label="Filter PO Batch"
                className="min-w-[220px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">Semua PO Batch</option>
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

              {batchFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setBatchFilter("");
                    void fetchPage(1, { batch_id: "" });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <X className="h-3 w-3" />
                  <span>Reset Batch</span>
                </button>
              )}
            </div>

            {batchFilter && (
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                Menampilkan semua order di{" "}
                <strong>{selectedBatch?.title || "batch terpilih"}</strong>
              </p>
            )}
          </div>
        )}

        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12"
        >
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const nextQ = e.target.value;
                setSearchQuery(nextQ);
                if (searchDebounceRef.current) {
                  clearTimeout(searchDebounceRef.current);
                }
                searchDebounceRef.current = setTimeout(() => {
                  void fetchPage(1, { q: nextQ });
                }, 350);
              }}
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
                void fetchPage(1, { status: val });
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
                  void fetchPage(1, { pic_id: val });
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
                void fetchPage(1, { voided: val });
              }}
              aria-label="Filter status void"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="active">Hanya Aktif</option>
              <option value="voided">Hanya Voided</option>
              <option value="all">Semua (Aktif + Void)</option>
            </select>
          </div>

          <div className={isSuperAdmin ? "lg:col-span-1" : "lg:col-span-2"}>
            <button
              type="submit"
              disabled={isLoading}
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
                <th className="px-4 py-3">Tgl Dibuat</th>
                <th className="px-4 py-3">Terakhir Update</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800" aria-busy={isLoading}>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-3.5">
                      <Skeleton className="h-4 w-28" />
                    </td>
                    <td className="space-y-1.5 px-4 py-3.5">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24 opacity-70" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="ml-auto h-4 w-24" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="h-3.5 w-28 opacity-70" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="h-3.5 w-28 opacity-70" />
                    </td>
                    <td className="px-4 py-3.5">
                      <Skeleton className="ml-auto h-7 w-16 rounded-lg" />
                    </td>
                  </tr>
                ))
              ) : data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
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
                          <Badge variant="danger" className="font-sans text-[10px] font-bold">
                            VOID
                          </Badge>
                        )}
                      </div>
                      {order.batch_title && (
                        <div className="mt-1">
                          <Badge variant="info" className="font-sans text-[10px]">
                            {order.batch_title}
                          </Badge>
                        </div>
                      )}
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
                      {resolvePicLabel(order)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral">
                        {resolveOrderStatusLabel(order, statuses)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatIDR(Number(order.total_amount) || 0)}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {formatDateWIB(order.created_at)}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {formatOrderLastUpdated(order)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyTrackLink(order)}
                          title="Salin Link Tracking"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {copiedOrderId === order.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Link2 className="h-3.5 w-3.5 text-[#2323FF] dark:text-[#00F0FF]" />
                          )}
                          <span className="hidden sm:inline">
                            {copiedOrderId === order.id ? "Disalin" : "Link"}
                          </span>
                        </button>
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Detail</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {(totalPages > 1 || data.page > 1) && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span>
              Halaman {data.page} dari {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Halaman sebelumnya"
                disabled={data.page <= 1 || isLoading}
                onClick={() => void fetchPage(data.page - 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Halaman berikutnya"
                disabled={data.page >= totalPages || isLoading}
                onClick={() => void fetchPage(data.page + 1)}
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
