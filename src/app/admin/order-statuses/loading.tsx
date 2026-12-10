import React from "react";
import Skeleton from "@/components/atoms/Skeleton";

export default function AdminOrderStatusesLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <Skeleton className="h-9 w-24 rounded-xl" />
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <Skeleton className="h-9 rounded-xl sm:col-span-4" />
          <Skeleton className="h-9 rounded-xl sm:col-span-5" />
          <Skeleton className="h-9 rounded-xl sm:col-span-3" />
        </div>
      </div>

      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
