import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowLeft,
  FileText,
  MessageCircle,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import { fetchPublicTnc } from "@/lib/public-tnc";

export const dynamic = "force-dynamic";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";

export const metadata: Metadata = {
  title: `Syarat & Ketentuan — ${storeName}`,
  description: `Informasi resmi mengenai kebijakan pemesanan, pengiriman, dan refund di ${storeName}.`,
};

export default async function PublicTncPage() {
  const { types, error } = await fetchPublicTnc();

  const rawPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "";
  const digitsOnly = rawPhone.replace(/[^0-9]/g, "");
  const cleanWaPhone = digitsOnly.startsWith("0")
    ? `62${digitsOnly.slice(1)}`
    : digitsOnly;
  const waAskUrl = cleanWaPhone
    ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
        `Halo admin ${storeName}, saya ingin bertanya mengenai Syarat & Ketentuan pemesanan.`
      )}`
    : null;

  return (
    <div className="min-h-screen bg-slate-50/70 pb-20 dark:bg-slate-950">
      {/* Header Navigasi */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Katalog</span>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggleButton />
            <Link href="/" className="flex items-center gap-2">
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg shadow-2xs ring-1 ring-slate-200/80 dark:ring-slate-700">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/flypick-logo.png"
                  alt={storeName}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="hidden text-sm font-extrabold tracking-tight text-slate-900 sm:inline dark:text-white">
                {storeName}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-8 sm:px-6">
        {/* Hero */}
        <div className="text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Kebijakan &amp; Ketentuan Layanan</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Syarat &amp; Ketentuan
          </h1>
        </div>

        {/* Quick Jump Pills */}
        {types.length > 1 && (
          <nav
            aria-label="Navigasi kategori syarat dan ketentuan"
            className="flex flex-wrap items-center justify-center gap-2"
          >
            {types.map((t) => (
              <a
                key={t.code}
                href={`#${t.code}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-900 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
              >
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                <span>{t.name}</span>
              </a>
            ))}
          </nav>
        )}

        {/* Error Banner */}
        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Daftar Section TnC */}
        {types.length === 0 && !error ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <FileText className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Syarat &amp; Ketentuan belum tersedia
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Silakan hubungi admin untuk informasi ketentuan pemesanan terbaru.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {types.map((section) => (
              <section
                key={section.code}
                id={section.code}
                className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900 sm:text-lg dark:text-white">
                      {section.name}
                    </h2>
                    <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {section.items.length} poin
                    </span>
                  </div>
                  {section.description && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {section.description}
                    </p>
                  )}
                </div>

                <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                  {section.items.map((item, idx) => (
                    <li
                      key={`${section.code}-${idx}-${item.title}`}
                      className="flex gap-3.5 px-5 py-4 sm:px-6"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-slate-700">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h3>
                        {item.body && (
                          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                            {item.body}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}

        {/* CTA Bantuan */}
        {waAskUrl && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-emerald-200/80 bg-emerald-50/70 p-5 text-center sm:flex-row sm:text-left dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div>
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Masih ada pertanyaan soal ketentuan?
              </p>
              <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
                Tim {storeName} siap membantu menjelaskan sebelum Anda checkout.
              </p>
            </div>
            <a
              href={waAskUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Tanya Admin via WA</span>
            </a>
          </div>
        )}

        {/* Footer Links */}
        <footer className="flex flex-wrap items-center justify-center gap-5 pt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Link href="/" className="hover:text-slate-900 dark:hover:text-white">
            Beranda
          </Link>
          <Link
            href="/catalog"
            className="hover:text-slate-900 dark:hover:text-white"
          >
            Katalog
          </Link>
          <Link
            href="/track"
            className="hover:text-slate-900 dark:hover:text-white"
          >
            Lacak Order
          </Link>
        </footer>
      </main>
    </div>
  );
}
