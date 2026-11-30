import React from "react";

export default function CatalogLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-slate-50 to-slate-100/70 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 animate-pulse">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="hidden space-y-1.5 sm:block">
              <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
          <div className="h-10 flex-1 max-w-md rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Hero Banner */}
        <div className="mb-6 rounded-3xl bg-slate-900/90 p-6 sm:mb-8 sm:p-9 dark:bg-slate-900">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl space-y-3">
              <div className="h-6 w-40 rounded-full bg-white/10" />
              <div className="h-9 w-3/4 rounded-xl bg-white/15" />
              <div className="h-4 w-full rounded bg-white/10" />
              <div className="h-4 w-2/3 rounded bg-white/10" />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:w-[440px] lg:shrink-0 lg:grid-cols-1">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-2xl border border-white/10 bg-white/5"
                />
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar Filter + Product Grid */}
        <div className="flex flex-col gap-8 lg:flex-row">
          {/* Left Sidebar Filter (Desktop) */}
          <aside className="hidden w-64 shrink-0 space-y-6 lg:block">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-800" />
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-9 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70"
                />
              ))}
            </div>
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-9 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70"
                />
              ))}
            </div>
          </aside>

          {/* Right Product Area */}
          <div className="min-w-0 flex-1 space-y-6">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="flex items-center gap-2">
                <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-9 w-44 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>

            {/* Grid 1 / 2 / 3 cols */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="aspect-square bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-3 p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <div className="h-6 w-20 rounded-md bg-slate-200 dark:bg-slate-800" />
                      <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800" />
                    </div>
                    <div className="h-4 w-full rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-6 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="h-9 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
