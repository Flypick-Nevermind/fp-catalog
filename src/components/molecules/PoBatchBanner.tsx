"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, Clock, Flame, Plane } from "lucide-react";
import {
  fetchNextPublicPoBatch,
  formatBatchEndDateID,
  formatCountdownCompact,
  getCountdownParts,
  getPoBatchPhase,
  type PoBatchOut,
} from "@/lib/po-batch";
import { cn } from "@/lib/utils";

interface PoBatchBannerProps {
  variant?: "banner" | "compact";
  batch?: PoBatchOut | null;
  className?: string;
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, "0");
}

export default function PoBatchBanner({
  variant = "banner",
  batch: batchProp,
  className,
}: PoBatchBannerProps) {
  const [resolvedBatch, setResolvedBatch] = useState<PoBatchOut | null>(
    batchProp ?? null
  );
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setNowMs(Date.now());

    if (batchProp !== undefined) {
      setResolvedBatch(batchProp);
    } else {
      fetchNextPublicPoBatch().then((data) => {
        if (active) setResolvedBatch(data);
      });
    }

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [batchProp]);

  if (!resolvedBatch || nowMs === null) {
    return null;
  }

  const phase = getPoBatchPhase(resolvedBatch, nowMs);
  const parts = getCountdownParts(resolvedBatch.end_date, nowMs);
  const closeDateLabel = formatBatchEndDateID(resolvedBatch.end_date);

  const isClosingSoon = phase === "closing_soon";
  const isClosed = phase === "closed";

  // Varian kompak untuk halaman detail produk & drawer daftar titipan
  if (variant === "compact") {
    return (
      <div
        data-testid="po-batch-banner"
        data-variant="compact"
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border px-3.5 py-2.5 text-xs transition-colors",
          isClosed
            ? "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            : isClosingSoon
              ? "border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
              : "border-indigo-200/80 bg-indigo-50/70 text-slate-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-100",
          className
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="relative flex h-2 w-2 shrink-0">
            {!isClosed && (
              <span
                className={cn(
                  "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                  isClosingSoon ? "bg-amber-500" : "bg-emerald-500"
                )}
              />
            )}
            <span
              className={cn(
                "relative inline-flex h-2 w-2 rounded-full",
                isClosed
                  ? "bg-slate-400"
                  : isClosingSoon
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              )}
            />
          </span>

          <span className="font-bold">{resolvedBatch.title}</span>
          <span className="text-slate-400 dark:text-slate-500">•</span>
          <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
            <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" />
            {isClosed ? (
              <span>PO Tutup</span>
            ) : (
              <span>Tutup dalam {formatCountdownCompact(parts)}</span>
            )}
          </span>
        </div>

        {closeDateLabel && !isClosed && (
          <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/70 dark:bg-slate-900/70 dark:text-slate-200 dark:ring-slate-700">
            <Plane className="h-3 w-3 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Tutup {closeDateLabel}</span>
          </span>
        )}
      </div>
    );
  }

  // Varian banner utama untuk halaman /catalog
  return (
    <section
      aria-label="Jadwal PO Batch"
      data-testid="po-batch-banner"
      data-variant="banner"
      className={cn(
        "relative overflow-hidden rounded-2xl border p-4 shadow-xs sm:px-5 sm:py-4",
        isClosed
          ? "border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          : isClosingSoon
            ? "border-amber-300/80 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white text-slate-900 dark:border-amber-800/70 dark:from-amber-950/50 dark:via-slate-900 dark:to-slate-900 dark:text-slate-100"
            : "border-[#2323FF]/20 bg-gradient-to-r from-[#EEF2FF] via-white to-[#ECFEFF] text-slate-900 dark:border-[#00F0FF]/25 dark:from-[#0E0F12] dark:via-[#151828] dark:to-[#111827] dark:text-white",
        className
      )}
    >
      <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
        {/* Kiri: Badge, Judul Batch, dan Tanggal Tutup */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider",
                isClosed
                  ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  : isClosingSoon
                    ? "bg-amber-500 text-white"
                    : "bg-[#2323FF] text-white dark:bg-[#00F0FF]/15 dark:text-[#00F0FF] dark:ring-1 dark:ring-[#00F0FF]/35"
              )}
            >
              {isClosingSoon ? (
                <Flame className="h-3 w-3" />
              ) : (
                <Plane className="h-3 w-3" />
              )}
              <span>
                {isClosed
                  ? "PO Ditutup"
                  : isClosingSoon
                    ? "Segera Tutup"
                    : "Open PO"}
              </span>
            </span>

            <h2 className="text-sm font-extrabold tracking-tight sm:text-base">
              {resolvedBatch.title}
            </h2>

            {closeDateLabel && !isClosed && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  isClosingSoon
                    ? "bg-white/90 text-amber-900 ring-1 ring-amber-200 dark:bg-slate-800 dark:text-amber-200 dark:ring-amber-800/60"
                    : "bg-white text-slate-700 ring-1 ring-slate-200/90 dark:!bg-white/10 dark:text-slate-100 dark:ring-white/15"
                )}
              >
                <CalendarClock className="h-3 w-3 shrink-0 text-[#2323FF] dark:text-[#00F0FF]" />
                <span>Tutup PO: {closeDateLabel}</span>
              </span>
            )}
          </div>

          <p
            className={cn(
              "text-xs leading-relaxed",
              isClosed
                ? "text-slate-500 dark:text-slate-400"
                : isClosingSoon
                  ? "text-amber-900/80 dark:text-amber-200/80"
                  : "text-slate-600 dark:text-slate-300"
            )}
          >
            {isClosed
              ? "Kloter PO ini sudah ditutup. Simpan produk ke Favorit atau hubungi admin untuk jadwal batch berikutnya."
              : resolvedBatch.description?.trim() ||
                "Pesan sekarang via WhatsApp agar barang Anda langsung ikut kloter pengiriman batch ini."}
          </p>
        </div>

        {/* Kanan: Countdown Timer */}
        {!isClosed && (
          <div className="flex shrink-0 items-center gap-2 self-start md:self-center">
            <span
              className={cn(
                "hidden text-[11px] font-semibold sm:inline",
                isClosingSoon
                  ? "text-amber-900/80 dark:text-amber-200/80"
                  : "text-slate-500 dark:text-slate-300"
              )}
            >
              Tutup dalam:
            </span>
            <div className="flex items-center gap-1.5 tabular-nums">
              {[
                { label: "Hari", value: pad2(parts.days) },
                { label: "Jam", value: pad2(parts.hours) },
                { label: "Mnt", value: pad2(parts.minutes) },
                { label: "Dtk", value: pad2(parts.seconds) },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className={cn(
                    "flex min-w-[44px] flex-col items-center rounded-xl px-2 py-1.5 text-center",
                    isClosingSoon
                      ? "bg-amber-600 text-white shadow-2xs"
                      : "bg-white text-slate-900 shadow-2xs ring-1 ring-[#2323FF]/15 dark:!bg-white/10 dark:text-white dark:ring-white/15"
                  )}
                >
                  <span className="font-mono text-sm font-extrabold leading-none">
                    {unit.value}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 text-[9px] font-semibold uppercase tracking-wide",
                      isClosingSoon
                        ? "text-amber-100"
                        : "text-slate-500 dark:text-slate-300"
                    )}
                  >
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
