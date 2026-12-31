"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, Handshake, Search } from "lucide-react";
import Badge from "@/components/atoms/Badge";
import { getPoBatchPhase, type PoBatchOut } from "@/lib/po-batch";
import { formatDateWIB, formatIDR } from "@/lib/utils";

export interface PoBatchReportRow {
  batch: PoBatchOut;
  activeOrdersCount: number;
  totalRevenue: number;
  totalPaid: number;
  partners: { name: string; title: string; paid: number }[];
}

interface AdminPoBatchReportsProps {
  rows: PoBatchReportRow[];
}

const ROWS_PER_PAGE = 10;

export default function AdminPoBatchReports({
  rows,
}: AdminPoBatchReportsProps) {
  const [selectedBatchId, setSelectedBatchId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "past">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedBatchId !== "all" && r.batch.id !== selectedBatchId) {
        return false;
      }
      if (statusFilter !== "all") {
        const phase = getPoBatchPhase(r.batch, now);
        if (statusFilter === "active" && phase === "closed") return false;
        if (statusFilter === "past" && phase !== "closed") return false;
      }
      if (q) {
        const matchBatch = r.batch.title.toLowerCase().includes(q);
        const matchPartner = r.partners.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.title.toLowerCase().includes(q)
        );
        if (!matchBatch && !matchPartner) return false;
      }
      return true;
    });
  }, [rows, selectedBatchId, statusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * ROWS_PER_PAGE;
    return filteredRows.slice(start, start + ROWS_PER_PAGE);
  }, [filteredRows, safePage]);

  const totals = useMemo(() => {
    const activeOrdersCount = filteredRows.reduce(
      (s, r) => s + r.activeOrdersCount,
      0
    );
    const totalRevenue = filteredRows.reduce((s, r) => s + r.totalRevenue, 0);
    const totalPaid = filteredRows.reduce((s, r) => s + r.totalPaid, 0);
    const margin = totalRevenue - totalPaid;
    const marginPct =
      totalRevenue > 0 ? Math.round((margin / totalRevenue) * 100) : 0;
    return { activeOrdersCount, totalRevenue, totalPaid, margin, marginPct };
  }, [filteredRows]);

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            <FileSpreadsheet className="h-5 w-5 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Laporan Margin PO Batch</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Rekap omzet order aktif, pengeluaran ke seluruh partner/jastiper, dan estimasi keuntungan per PO batch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari batch / partner..."
              className="w-44 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <select
            value={selectedBatchId}
            onChange={(e) => {
              setSelectedBatchId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter PO Batch"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">Semua PO Batch</option>
            {rows.map((r) => (
              <option key={r.batch.id} value={r.batch.id}>
                {r.batch.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "active" | "past");
              setPage(1);
            }}
            aria-label="Filter Status PO Batch"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">Semua Status</option>
            <option value="active">Batch Aktif</option>
            <option value="past">Batch Selesai</option>
          </select>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Omzet ({totals.activeOrdersCount} Order Aktif)
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
            {formatIDR(totals.totalRevenue)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Dibayar ke Partner ({filteredRows.length} Batch)
          </p>
          <p className="mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-400">
            {formatIDR(totals.totalPaid)}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            totals.margin >= 0
              ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20"
              : "border-red-200 bg-red-50/60 dark:border-red-900/50 dark:bg-red-950/20"
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Estimasi Margin ({totals.marginPct}%)
          </p>
          <p
            className={`mt-1 text-xl font-extrabold ${
              totals.margin >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-red-700 dark:text-red-400"
            }`}
          >
            {formatIDR(totals.margin)}
          </p>
        </div>
      </div>

      {/* Per-Batch Breakdown Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">PO Batch</th>
                <th className="px-5 py-3">Partner / Jastiper</th>
                <th className="px-5 py-3 text-right">Order Aktif</th>
                <th className="px-5 py-3 text-right">Omzet</th>
                <th className="px-5 py-3 text-right">Dibayar Partner</th>
                <th className="px-5 py-3 text-right">Margin</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-xs text-slate-500"
                  >
                    Tidak ada data PO batch yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const phase = getPoBatchPhase(row.batch);
                  const margin = row.totalRevenue - row.totalPaid;
                  const marginPct =
                    row.totalRevenue > 0
                      ? Math.round((margin / row.totalRevenue) * 100)
                      : 0;

                  return (
                    <tr
                      key={row.batch.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {row.batch.title}
                          </span>
                          {phase === "closed" ? (
                            <Badge variant="neutral">Selesai</Badge>
                          ) : (
                            <Badge variant="success">Aktif</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Tutup: {formatDateWIB(row.batch.end_date)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {row.partners.length === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <div className="space-y-1">
                            {row.partners.map((p, idx) => (
                              <div
                                key={`${row.batch.id}-p-${idx}`}
                                className="flex items-center gap-1.5 text-[11px]"
                              >
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                                  {p.name}
                                </span>
                                <span className="text-slate-500">
                                  ({formatIDR(p.paid)})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold">
                        {row.activeOrdersCount}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-900 dark:text-white">
                        {formatIDR(row.totalRevenue)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-amber-700 dark:text-amber-400">
                        {formatIDR(row.totalPaid)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-bold ${
                          margin >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {formatIDR(margin)} ({marginPct}%)
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/admin/po-batches/${row.batch.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300"
                        >
                          <Handshake className="h-3 w-3" />
                          <span>Detail</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredRows.length > ROWS_PER_PAGE && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span>
              Halaman {safePage} dari {totalPages} ({filteredRows.length} batch)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
