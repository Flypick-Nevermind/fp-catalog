import React from "react";
import Skeleton from "@/components/atoms/Skeleton";

export default function PublicTncLoading() {
  return (
    <div className="min-h-screen bg-slate-50/70 pb-20 dark:bg-slate-950">
      <div className="border-b border-slate-200/80 bg-white/90 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-28 rounded-lg" />
        </div>
      </div>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-8 sm:px-6">
        <div className="flex flex-col items-center space-y-2.5">
          <Skeleton className="h-6 w-48 rounded-full" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>

        <div className="flex justify-center gap-2">
          <Skeleton className="h-8 w-36 rounded-full" />
          <Skeleton className="h-8 w-40 rounded-full" />
        </div>

        {[0, 1].map((card) => (
          <div
            key={card}
            className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <Skeleton className="h-5 w-44" />
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex gap-3.5 px-6 py-4">
                  <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3.5 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}
