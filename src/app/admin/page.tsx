import React from "react";
import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  ClipboardList,
  Coins,
  Package,
  Plus,
} from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import { listOrdersAction } from "@/app/actions/orders";
import { listOrderStatusesAction } from "@/app/actions/order-statuses";
import { listPoBatchesAction } from "@/app/actions/po-batches";
import { listAdminProductsPagedAction } from "@/app/actions/product";
import { listAdminYuanRatesAction } from "@/app/actions/yuan-rates";
import Badge from "@/components/atoms/Badge";
import PoBatchBanner from "@/components/molecules/PoBatchBanner";
import { resolveOrderStatusLabel } from "@/lib/order-utils";
import { formatDateWIB, formatIDR } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminDashboardPage() {
  noStore();

  const [
    session,
    allProductsRes,
    publishedProductsRes,
    draftProductsRes,
    ordersRes,
    statusesRes,
    activeBatchesRes,
    yuanRatesRes,
  ] = await Promise.all([
    getAdminSession(),
    listAdminProductsPagedAction({ page: 1, perPage: 1 }),
    listAdminProductsPagedAction({ page: 1, perPage: 1, status: "published" }),
    listAdminProductsPagedAction({ page: 1, perPage: 1, status: "draft" }),
    listOrdersAction({ voided: "active", page: 1, per_page: 5 }),
    listOrderStatusesAction(),
    listPoBatchesAction({ status: "active", page: 1, per_page: 5 }),
    listAdminYuanRatesAction(),
  ]);

  const adminName =
    session?.user?.display_name || session?.user?.email || "Admin";
  const totalProducts = allProductsRes.data?.total ?? 0;
  const publishedProducts = publishedProductsRes.data?.total ?? 0;
  const draftProducts = draftProductsRes.data?.total ?? 0;

  const recentOrders = ordersRes.data?.items || [];
  const activeOrdersTotal = ordersRes.data?.total ?? 0;
  const statuses = statusesRes.data || [];

  const activeBatches = activeBatchesRes.data?.items || [];
  const activeBatchesTotal = activeBatchesRes.data?.total ?? 0;
  const nextActiveBatch = activeBatches[0] || null;

  const yuanRates = yuanRatesRes.data || [];
  const activeYuanRate =
    yuanRates.find((r) => r.is_active) || yuanRates[0] || null;

  const backendWarning =
    (!allProductsRes.success && allProductsRes.error) ||
    (!ordersRes.success && ordersRes.error) ||
    null;

  return (
    <div className="space-y-6">
      {backendWarning && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Sebagian data gagal dimuat</p>
            <p className="mt-0.5">{backendWarning}</p>
          </div>
        </div>
      )}

      {/* Greeting & Quick Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Halo, {adminName}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ringkasan katalog, pesanan aktif, jadwal PO batch, dan kurs Yuan
            hari ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/orders/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Buat Order</span>
          </Link>
          <Link
            href="/admin/products/new"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Package className="h-3.5 w-3.5" />
            <span>Tambah Produk</span>
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href="/admin/products"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Produk
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {totalProducts}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {publishedProducts} tayang • {draftProducts} draft
          </p>
        </Link>

        <Link
          href="/admin/orders"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Order Aktif
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <ClipboardList className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {activeOrdersTotal}
          </p>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            <span>Kelola semua order</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </p>
        </Link>

        <Link
          href="/admin/po-batches"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              PO Batch Aktif
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {activeBatchesTotal}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
            {nextActiveBatch
              ? `Terdekat: ${nextActiveBatch.title}`
              : "Belum ada batch aktif"}
          </p>
        </Link>

        <Link
          href="/admin/yuan-rates"
          className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Kurs Yuan Aktif
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {activeYuanRate
              ? formatIDR(Number(activeYuanRate.rate) || 0)
              : "-"}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {activeYuanRate ? "Per 1 CNY (Yuan)" : "Belum ada kurs aktif"}
          </p>
        </Link>
      </div>

      {/* Preview PO Batch Terdekat */}
      {nextActiveBatch && (
        <PoBatchBanner variant="banner" batch={nextActiveBatch} />
      )}

      {/* Order Terbaru */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Order Aktif Terbaru
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              5 pesanan terakhir yang sedang berjalan
            </p>
          </div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            Belum ada order aktif.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3">Tanggal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="hover:underline"
                      >
                        {order.code}
                      </Link>
                      {order.batch_title && (
                        <div className="mt-1">
                          <Badge
                            variant="info"
                            className="font-sans text-[10px]"
                          >
                            {order.batch_title}
                          </Badge>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {order.customer_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {order.customer_phone}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant="neutral">
                        {resolveOrderStatusLabel(order, statuses)}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatIDR(Number(order.total_amount) || 0)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-[11px] text-slate-500">
                      {formatDateWIB(order.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
