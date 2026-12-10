"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Edit3,
  ExternalLink,
  Loader2,
  Megaphone,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  deleteAdminAdAction,
  getAdminAdStatsAction,
  listAdminAdsAction,
} from "@/app/actions/ads";
import { formatDateWIB, formatIDR } from "@/lib/utils";
import type { Ad, AdState, AdStatsDetail, AdStatus } from "@/types/database";

interface AdminAdsManagerProps {
  initialAds: Ad[];
  initialError?: string | null;
}

function StateBadge({ state }: { state?: AdState }) {
  const styles: Record<AdState, string> = {
    live: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60",
    scheduled: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/60",
    expired: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60",
    draft: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };
  const label = state || "draft";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        styles[label] || styles.draft
      }`}
    >
      {label}
    </span>
  );
}

export default function AdminAdsManager({
  initialAds,
  initialError = null,
}: AdminAdsManagerProps) {
  const [ads, setAds] = useState<Ad[]>(initialAds);
  const [listError, setListError] = useState<string | null>(initialError);
  const [statusFilter, setStatusFilter] = useState<AdStatus | "all">("all");
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isInitialMountRef = useRef(true);
  const listReqIdRef = useRef(0);
  const statsReqIdRef = useRef(0);

  // Modal Stats state
  const [statsAd, setStatsAd] = useState<Ad | null>(null);
  const [statsDetail, setStatsDetail] = useState<AdStatsDetail | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  const reloadAds = useCallback(async (filter: AdStatus | "all") => {
    const reqId = ++listReqIdRef.current;
    setIsLoadingList(true);
    try {
      const res = await listAdminAdsAction(filter);
      if (reqId !== listReqIdRef.current) return;
      if (res.success && res.data) {
        setAds(res.data);
        setListError(null);
      } else {
        const msg = res.error || "Gagal memuat daftar iklan.";
        setListError(msg);
        toast.error(msg);
      }
    } catch {
      if (reqId !== listReqIdRef.current) return;
      const msg = "Gagal terhubung ke server.";
      setListError(msg);
      toast.error(msg);
    } finally {
      if (reqId === listReqIdRef.current) {
        setIsLoadingList(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    void reloadAds(statusFilter);
  }, [statusFilter, reloadAds]);

  const handleDelete = async (ad: Ad) => {
    if (deletingId) return;
    const confirmed = window.confirm(
      `Hapus iklan "${ad.name}"? Riwayat event juga akan ikut terhapus.`
    );
    if (!confirmed) return;

    setDeletingId(ad.id);
    try {
      const res = await deleteAdminAdAction(ad.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus iklan.");
        return;
      }

      toast.success("Iklan berhasil dihapus.");
      await reloadAds(statusFilter);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setDeletingId(null);
    }
  };

  const openStatsModal = async (ad: Ad) => {
    const reqId = ++statsReqIdRef.current;
    setStatsAd(ad);
    setStatsDetail(null);
    setIsLoadingStats(true);
    try {
      const res = await getAdminAdStatsAction(ad.id, 31);
      if (reqId !== statsReqIdRef.current) return;

      if (!res.success || !res.data) {
        toast.error(res.error || "Gagal memuat statistik iklan.");
        return;
      }
      setStatsDetail(res.data);
    } catch {
      if (reqId !== statsReqIdRef.current) return;
      toast.error("Gagal terhubung ke server.");
    } finally {
      if (reqId === statsReqIdRef.current) {
        setIsLoadingStats(false);
      }
    }
  };

  const closeStatsModal = () => {
    statsReqIdRef.current++;
    setStatsAd(null);
    setStatsDetail(null);
    setIsLoadingStats(false);
  };

  const dailyRows = Array.isArray(statsDetail?.daily) ? statsDetail.daily : [];

  return (
    <div className="space-y-6">
      {/* Header & Action */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Megaphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Manajemen Iklan Banner
            </h2>
            <p className="text-xs text-slate-500">
              Kelola slot banner berbobot, periode tayang, dan halaman detail
              WYSIWYG.
            </p>
          </div>
        </div>

        <Link
          href="/admin/ads/new"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>Buat Iklan</span>
        </Link>
      </div>

      {listError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{listError}</span>
        </div>
      )}

      {/* Filter Status */}
      <div className="flex items-center gap-2">
        {(["all", "published", "draft"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              statusFilter === st
                ? "bg-slate-900 text-white shadow-2xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {st === "all"
              ? "Semua"
              : st === "published"
              ? "Published"
              : "Draft"}
          </button>
        ))}
        {isLoadingList && (
          <Loader2 className="ml-2 h-4 w-4 animate-spin text-slate-400" />
        )}
      </div>

      {/* Daftar Iklan */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {ads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Megaphone className="mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">
              Belum ada iklan
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik &ldquo;Buat Iklan&rdquo; untuk menambahkan banner iklan
              pertama di tab baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Iklan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Budget &amp; Porsi</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ads.map((ad) => (
                  <tr key={ad.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ad.image_url}
                          alt={ad.name}
                          className="h-12 w-20 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">
                            {ad.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {ad.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StateBadge state={ad.state} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>{formatDateWIB(ad.active_from)}</span>
                      </div>
                      <div className="mt-0.5 pl-5 text-[11px] text-slate-400">
                        s/d {formatDateWIB(ad.active_until)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">
                        {formatIDR(Number(ad.daily_budget) || 0)}/hari
                      </p>
                      {typeof ad.total_billing === "number" && (
                        <p className="text-[11px] text-slate-500">
                          Total: {formatIDR(Number(ad.total_billing) || 0)}
                        </p>
                      )}
                      {typeof ad.share_hari_ini === "number" && (
                        <p className="mt-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          Porsi hari ini:{" "}
                          {(ad.share_hari_ini * 100).toFixed(1)}%
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {ad.state === "live" && (
                          <a
                            href={`/ads/${ad.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Lihat halaman publik ${ad.name}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Lihat halaman detail publik"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          aria-label={`Lihat statistik ${ad.name}`}
                          onClick={() => void openStatsModal(ad)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Statistik"
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          href={`/admin/ads/${ad.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Edit ${ad.name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit di tab baru"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Hapus ${ad.name}`}
                          disabled={deletingId === ad.id}
                          onClick={() => void handleDelete(ad)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          title="Hapus"
                        >
                          {deletingId === ad.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Statistik */}
      {statsAd && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Statistik Iklan
                </h3>
                <p className="text-xs text-slate-500">{statsAd.name}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal statistik"
                onClick={closeStatsModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {isLoadingStats ? (
                <div className="flex h-48 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                </div>
              ) : statsDetail ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Impressions
                      </p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                        {statsDetail.impressions}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Clicks
                      </p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                        {statsDetail.clicks}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Shares
                      </p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                        {statsDetail.shares}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        CTR
                      </p>
                      <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {((Number(statsDetail.ctr) || 0) * 100).toFixed(2)}%
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Riwayat Harian (31 Hari Terakhir)
                    </h4>
                    {dailyRows.length === 0 ? (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                        Belum ada aktivitas harian.
                      </p>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                            <tr>
                              <th className="px-3.5 py-2.5">Tanggal</th>
                              <th className="px-3.5 py-2.5">Impressions</th>
                              <th className="px-3.5 py-2.5">Clicks</th>
                              <th className="px-3.5 py-2.5">Shares</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 tabular-nums">
                            {dailyRows.map((row) => (
                              <tr key={row.date}>
                                <td className="px-3.5 py-2 font-medium text-slate-800">
                                  {row.date}
                                </td>
                                <td className="px-3.5 py-2 text-slate-600">
                                  {row.impressions}
                                </td>
                                <td className="px-3.5 py-2 text-slate-600">
                                  {row.clicks}
                                </td>
                                <td className="px-3.5 py-2 text-slate-600">
                                  {row.shares}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

