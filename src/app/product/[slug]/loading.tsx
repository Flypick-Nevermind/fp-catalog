import React from "react";

export default function ProductDetailLoading() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 animate-pulse">
      <div className="h-16 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 h-4 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="aspect-square rounded-3xl bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="space-y-5 lg:col-span-6">
            <div className="h-6 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="h-9 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-8 w-40 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-12 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </main>
    </div>
  );
}
