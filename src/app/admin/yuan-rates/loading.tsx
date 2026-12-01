import React from "react";

export default function AdminYuanRatesLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-6 w-56 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3.5 w-72 rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>

      {/* Active Rate Highlight Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 shrink-0 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-5 w-14 rounded-full bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="h-8 w-52 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="flex flex-wrap gap-4">
                <div className="h-3 w-40 rounded bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-3 w-36 rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
          </div>
          <div className="h-9 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>

      {/* History Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="space-y-1.5">
            <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-64 rounded bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-6 w-14 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="grid grid-cols-6 gap-4">
            <div className="h-3 w-12 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-14 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="ml-auto h-3 w-10 rounded bg-slate-200 dark:bg-slate-700" />
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="grid grid-cols-6 items-center gap-4 px-5 py-4"
            >
              <div className="h-5 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-32 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="ml-auto flex items-center gap-1.5">
                <div className="h-7 w-14 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="h-7 w-16 rounded-lg bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
