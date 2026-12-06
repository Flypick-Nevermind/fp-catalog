import React from "react";
import { Clock, User } from "lucide-react";
import type { OrderStatusEventOut } from "@/app/actions/orders";
import { formatDateWIB } from "@/lib/utils";

interface OrderTimelineProps {
  events: OrderStatusEventOut[];
}

export default function OrderTimeline({ events }: OrderTimelineProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-slate-100">
        Riwayat Status (Snapshot)
      </h2>
      {events.length === 0 ? (
        <p className="text-xs text-slate-500">Belum ada riwayat status.</p>
      ) : (
        <ol className="space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
          {events.map((ev) => (
            <li key={ev.id} className="relative text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {ev.status_name_snapshot ||
                  ev.status_name ||
                  ev.status_code ||
                  ev.status ||
                  "-"}
              </span>
              {ev.note && (
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  {ev.note}
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatDateWIB(ev.at || ev.created_at)}
                </span>
                {(ev.actor_name || ev.actor_email) && (
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3 w-3" />
                    {ev.actor_name || ev.actor_email}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
