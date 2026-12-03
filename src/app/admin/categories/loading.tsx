import React from "react";

export default function AdminCategoriesLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-64 rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-8 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 h-24 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="space-y-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/70"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
