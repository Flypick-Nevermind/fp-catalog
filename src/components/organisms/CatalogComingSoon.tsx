"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  FileText,
  MessageCircle,
  PackageSearch,
  Rocket,
  Sparkles,
} from "lucide-react";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import {
  formatLaunchDateWIB,
  getLaunchCountdownParts,
} from "@/lib/catalog-launch";

interface CatalogComingSoonProps {
  launchAtMs: number;
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, "0");
}

export default function CatalogComingSoon({
  launchAtMs,
}: CatalogComingSoonProps) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState<number | null>(null);
  const refreshedRef = useRef(false);

  const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";
  const rawPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "";
  const digitsOnly = rawPhone.replace(/[^0-9]/g, "");
  const cleanWaPhone = digitsOnly.startsWith("0")
    ? `62${digitsOnly.slice(1)}`
    : digitsOnly;

  const { dateLabel, timeLabel } = formatLaunchDateWIB(launchAtMs);

  const waUrl = cleanWaPhone
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
        `Halo admin ${storeName}, saya ingin bertanya mengenai launching katalog tanggal ${dateLabel}.`
      )}`
    : null;

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= launchAtMs && !refreshedRef.current) {
        refreshedRef.current = true;
        router.refresh();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [launchAtMs, router]);

  const countdown =
    nowMs !== null ? getLaunchCountdownParts(launchAtMs, nowMs) : null;

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-slate-50 via-white to-slate-100/80 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      {/* Header Navigasi */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="group flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-xs ring-1 ring-slate-200/80 transition-transform duration-300 group-hover:scale-105 dark:ring-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/flypick-logo.png"
                alt={storeName}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                {storeName}
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Official Curated Catalog
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/track"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <PackageSearch className="h-3.5 w-3.5 text-[#2323FF] dark:text-[#00F0FF]" />
              <span className="hidden sm:inline">Lacak Order</span>
            </Link>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      {/* Main Coming Soon Content */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <section
          aria-label="Katalog Akan Segera Hadir"
          data-testid="catalog-coming-soon"
          className="relative w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-7 text-center shadow-xl shadow-slate-200/50 sm:p-12 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#2323FF]/10 blur-3xl dark:bg-[#00F0FF]/10"
          />

          <div className="relative mx-auto max-w-xl">
            <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-[#2323FF]/20 bg-[#EEF2FF] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#2323FF] dark:border-[#00F0FF]/30 dark:bg-[#00F0FF]/10 dark:text-[#00F0FF]">
              <Rocket className="h-3.5 w-3.5" />
              <span>Pre-Launch Catalog</span>
            </div>

            <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Will Be Launching Soon
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              Katalog resmi <span className="font-bold">{storeName}</span>{" "}
              sedang dipersiapkan dan akan mulai dibuka pada:
            </p>

            <div className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 sm:text-sm dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100">
              <CalendarClock className="h-4 w-4 text-[#2323FF] dark:text-[#00F0FF]" />
              <span>
                {dateLabel} &bull; {timeLabel}
              </span>
            </div>

            {/* Live Countdown */}
            <div
              className="mt-7 grid grid-cols-4 gap-2.5 sm:gap-4"
              aria-label="Hitung mundur launching katalog"
            >
              {[
                { label: "Hari", value: countdown ? pad2(countdown.days) : "--" },
                { label: "Jam", value: countdown ? pad2(countdown.hours) : "--" },
                {
                  label: "Menit",
                  value: countdown ? pad2(countdown.minutes) : "--",
                },
                {
                  label: "Detik",
                  value: countdown ? pad2(countdown.seconds) : "--",
                },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/90 px-2 py-3.5 shadow-2xs sm:py-4 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="font-mono text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl dark:text-white">
                    {unit.value}
                  </div>
                  <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-[11px] dark:text-slate-400">
                    {unit.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>
                Halaman katalog akan terbuka otomatis saat waktu launching tiba.
              </span>
            </div>

            {/* CTAs */}
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto sm:text-sm"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Hubungi Admin via WhatsApp</span>
                </a>
              )}

              <Link
                href="/"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 sm:w-auto sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Kembali ke Beranda</span>
              </Link>

              <Link
                href="/tnc"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50 sm:w-auto sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FileText className="h-4 w-4" />
                <span>Syarat &amp; Ketentuan</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white/80 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 dark:text-slate-400">
          <p className="font-semibold">
            &copy; {new Date().getFullYear()} {storeName} &mdash; WE FLY. YOU
            PICK.
          </p>
          <div className="flex items-center gap-5 font-semibold">
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white">
              Beranda
            </Link>
            <Link
              href="/track"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Lacak Order
            </Link>
            <Link
              href="/tnc"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
