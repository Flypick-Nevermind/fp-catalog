import React from "react";

export default function AdminProductClassesLoading() {
  return (
    <div className="space-y-6 pb-12 animate-pulse">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-5 w-44 rounded bg-slate-200" />
          <div className="h-3 w-80 max-w-full rounded bg-slate-100" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-slate-200" />
          <div className="h-9 w-36 rounded-xl bg-slate-200" />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="grid grid-cols-6 gap-4">
            <div className="h-3 w-12 rounded bg-slate-200" />
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="h-3 w-14 rounded bg-slate-200" />
            <div className="h-3 w-14 rounded bg-slate-200" />
            <div className="ml-auto h-3 w-10 rounded bg-slate-200" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="grid grid-cols-6 items-center gap-4 px-5 py-4"
            >
              <div className="h-4 w-28 rounded bg-slate-200" />
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="h-3.5 w-40 rounded bg-slate-100" />
              <div className="h-3.5 w-8 rounded bg-slate-100" />
              <div className="h-6 w-16 rounded-lg bg-slate-100" />
              <div className="ml-auto flex gap-1.5">
                <div className="h-7 w-7 rounded-lg bg-slate-200" />
                <div className="h-7 w-7 rounded-lg bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
