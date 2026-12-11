import React from "react";

export default function AdminPriceRulesLoading() {
  return (
    <div className="space-y-6 pb-12 animate-pulse">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-5 w-52 rounded bg-slate-200" />
          <div className="h-3 w-96 max-w-full rounded bg-slate-100" />
        </div>
        <div className="h-9 w-36 rounded-xl bg-slate-200" />
      </div>

      {/* Form + Simulation Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="border-b border-slate-100 pb-3 space-y-1.5">
            <div className="h-4 w-40 rounded bg-slate-200" />
            <div className="h-3 w-48 rounded bg-slate-100" />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-28 rounded bg-slate-200" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
            </div>
          ))}
          <div className="h-10 w-full rounded-xl bg-slate-200" />
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="border-b border-slate-100 pb-3 space-y-1.5">
            <div className="h-4 w-36 rounded bg-slate-200" />
            <div className="h-3 w-56 rounded bg-slate-100" />
          </div>
          <div className="space-y-2.5">
            <div className="h-3 w-36 rounded bg-slate-200" />
            <div className="h-10 w-full rounded-xl bg-slate-100" />
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-7 w-20 rounded-lg bg-slate-100" />
              ))}
            </div>
          </div>
          <div className="h-24 rounded-2xl bg-slate-100" />
          <div className="space-y-2">
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-5/6 rounded bg-slate-100" />
            <div className="h-3 w-4/5 rounded bg-slate-100" />
          </div>
        </div>
      </div>

      {/* Rules Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-3.5 space-y-1.5">
          <div className="h-4 w-44 rounded bg-slate-200" />
          <div className="h-3 w-36 rounded bg-slate-100" />
        </div>
        <div className="divide-y divide-slate-100">
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="grid grid-cols-6 items-center gap-4 px-5 py-4"
            >
              <div className="h-5 w-14 rounded-full bg-slate-200" />
              <div className="h-4 w-36 rounded bg-slate-200" />
              <div className="h-3.5 w-32 rounded bg-slate-100" />
              <div className="h-3.5 w-16 rounded bg-slate-100" />
              <div className="h-3.5 w-20 rounded bg-slate-200" />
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
