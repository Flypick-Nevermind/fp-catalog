import React from "react";

export default function AdminProductFormLoading() {
  return (
    <div className="space-y-6 pb-12 animate-pulse">
      {/* Top Back Bar */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-3.5 w-64 rounded bg-slate-200 dark:bg-slate-800" />
      </div>

      {/* 3-Column Form Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Kolom Kiri (2/3) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Card Informasi Produk */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-44 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-28 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>

          {/* Card Spesifikasi Produk */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-8 w-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="h-14 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>

          {/* Card Galeri Foto */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-36 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>

        {/* Kolom Kanan (1/3) */}
        <div className="space-y-6">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
            <div className="h-11 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    </div>
  );
}
