import React from "react";
import Skeleton from "@/components/atoms/Skeleton";

export default function AdminOrdersLoading() {
  return (
    <div className="space-y-5" aria-busy="true">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-xl" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <Skeleton className="h-8 w-64 rounded-xl" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <Skeleton className="h-9 rounded-xl lg:col-span-4" />
          <Skeleton className="h-9 rounded-xl lg:col-span-3" />
          <Skeleton className="h-9 rounded-xl lg:col-span-2" />
          <Skeleton className="h-9 rounded-xl lg:col-span-2" />
          <Skeleton className="h-9 rounded-xl lg:col-span-1" />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
