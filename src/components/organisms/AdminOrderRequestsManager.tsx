"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  createAdminOrderRequestAction,
  deleteAdminOrderRequestAction,
  listAdminOrderRequestsAction,
} from "@/app/actions/order-requests";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import {
  computeOrderRequestEstimatedTotal,
  doesOrderRequestNeedPricing,
  isOrderRequestLinkPriced,
  ORDER_REQUESTS_UPDATED_EVENT,
  type OrderRequestOut,
} from "@/lib/order-requests";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminOrderRequestsManagerProps {
  initialItems: OrderRequestOut[];
  initialError?: string | null;
}

export default function AdminOrderRequestsManager({
  initialItems,
  initialError = null,
}: AdminOrderRequestsManagerProps) {
  const [items, setItems] = useState<OrderRequestOut[]>(initialItems);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "needs_pricing" | "ready" | "locked"
  >("all");

  // Create Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custNumber, setCustNumber] = useState("");
  const [firstUrl, setFirstUrl] = useState("");
  const [firstDesc, setFirstDesc] = useState("");
  const [firstQty, setFirstQty] = useState("1");
  const [isCreating, setIsCreating] = useState(false);

  const reloadList = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await listAdminOrderRequestsAction();
      if (!res.success) {
        const msg = res.error || "Gagal memuat daftar order request.";
        setError(msg);
        toast.error(msg);
        return;
      }
      setItems(res.data || []);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((req) => {
      const links = req.links || [];
      const pricedCount = links.filter(isOrderRequestLinkPriced).length;
      const allReady = links.length > 0 && pricedCount === links.length;

      if (statusFilter === "locked" && !req.is_lock) return false;
      if (statusFilter === "ready" && (links.length === 0 || doesOrderRequestNeedPricing(req))) return false;
      if (statusFilter === "needs_pricing" && !doesOrderRequestNeedPricing(req)) return false;

      if (q) {
        const matchBase = [req.cust_name, req.cust_number]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
        const matchLinks = links.some((l) =>
          [l.url_link, l.name, l.description]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        );
        if (!matchBase && !matchLinks) return false;
      }
      return true;
    });
  }, [items, searchQuery, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custNumber.trim() || !firstUrl.trim()) {
      toast.error("Nama customer, nomor HP, dan URL link wajib diisi.");
      return;
    }

    setIsCreating(true);
    try {
      const res = await createAdminOrderRequestAction({
        cust_name: custName.trim(),
        cust_number: custNumber.trim(),
        is_lock: false,
        links: [
          {
            url_link: firstUrl.trim(),
            description: firstDesc.trim(),
            qty: Math.max(1, Math.trunc(Number(firstQty) || 1)),
          },
        ],
      });
      if (!res.success) {
        toast.error(res.error || "Gagal membuat order request.");
        return;
      }
      toast.success("Order request dibuat.");
      window.dispatchEvent(new Event(ORDER_REQUESTS_UPDATED_EVENT));
      setIsCreateOpen(false);
      setCustName("");
      setCustNumber("");
      setFirstUrl("");
      setFirstDesc("");
      setFirstQty("1");
      await reloadList();
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (req: OrderRequestOut) => {
    if (
      !window.confirm(
        `Hapus request dari ${req.cust_name} (${req.cust_number})?`
      )
    ) {
      return;
    }
    const res = await deleteAdminOrderRequestAction(req.id);
    if (!res.success) {
      toast.error(res.error || "Gagal menghapus order request.");
      return;
    }
    toast.success("Order request dihapus.");
    window.dispatchEvent(new Event(ORDER_REQUESTS_UPDATED_EVENT));
    await reloadList();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            <Link2 className="h-5 w-5 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Request by Link</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Kelola permintaan titip beli via link dari customer, lengkapi nama barang, harga CNY, dan klasifikasi produk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/request"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Halaman Publik</span>
          </Link>

          <button
            type="button"
            onClick={() => void reloadList()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Buat Request</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama customer, nomor HP, atau URL link..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ["all", "Semua"],
              ["needs_pricing", "Perlu Harga"],
              ["ready", "Siap Convert"],
              ["locked", "Terkunci"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`rounded-xl border px-3 py-1.5 font-semibold transition ${
                statusFilter === val
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Kelengkapan Link</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Estimasi Total</th>
                <th className="px-5 py-3">Dibuat</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`}>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-32" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="ml-auto h-4 w-24" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="px-5 py-3.5">
                      <Skeleton className="ml-auto h-7 w-20 rounded-lg" />
                    </td>
                  </tr>
                ))
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-xs text-slate-500"
                  >
                    Belum ada order request yang sesuai.
                  </td>
                </tr>
              ) : (
                filteredItems.map((req) => {
                  const links = req.links || [];
                  const pricedCount = links.filter(
                    isOrderRequestLinkPriced
                  ).length;
                  const allReady =
                    links.length > 0 && pricedCount === links.length;
                  const estTotal = computeOrderRequestEstimatedTotal(links);

                  return (
                    <tr
                      key={req.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {req.cust_name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {req.cust_number}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-700 dark:text-slate-300">
                        {pricedCount}/{links.length} link terisi
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {allReady ? (
                            <Badge variant="success">Siap Convert</Badge>
                          ) : (
                            <Badge variant="warning">Perlu Harga</Badge>
                          )}
                          {req.is_lock && (
                            <Badge variant="neutral" className="gap-1">
                              <Lock className="h-3 w-3" />
                              <span>Lock</span>
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-900 dark:text-white">
                        {estTotal > 0 ? formatIDR(estTotal) : "-"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-[11px] text-slate-500">
                        {formatDateWIB(req.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/order-requests/${req.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                          >
                            <span>Kelola</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleDelete(req)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                            title="Hapus request"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Create */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Buat Order Request Baru
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nama Customer *
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Nama customer"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nomor HP / WA *
                </label>
                <input
                  type="text"
                  required
                  value={custNumber}
                  onChange={(e) => setCustNumber(e.target.value)}
                  placeholder="081234567890"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  URL Link Produk Pertama *
                </label>
                <input
                  type="url"
                  required
                  value={firstUrl}
                  onChange={(e) => setFirstUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Catatan
                  </label>
                  <input
                    type="text"
                    value={firstDesc}
                    onChange={(e) => setFirstDesc(e.target.value)}
                    placeholder="Warna / ukuran"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Qty *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={firstQty}
                    onChange={(e) => setFirstQty(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {isCreating && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
