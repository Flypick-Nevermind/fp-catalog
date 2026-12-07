import React from "react";

export default function TrackOrderLoading() {
  return (
    <div className="min-h-screen bg-slate-50/70 pb-20 dark:bg-slate-950">
      <div className="h-16 border-b border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950" />
      <main className="mx-auto max-w-4xl animate-pulse space-y-6 px-4 pt-8 sm:px-6">
        <div className="mx-auto flex max-w-md flex-col items-center space-y-2">
          <div className="h-6 w-44 rounded-full bg-slate-200 dark:bg-slate-800" />
          <div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-80 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
        <div className="h-32 rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      </main>
    </div>
  );
}
