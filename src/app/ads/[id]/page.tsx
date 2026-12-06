import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { fetchPublicAdDetail } from "@/lib/public-ads";
import { isSafeHttpUrl } from "@/lib/order-utils";
import SanitizedHtml from "@/components/atoms/SanitizedHtml";
import AdDetailShareButton from "@/components/atoms/AdDetailShareButton";

export const dynamic = "force-dynamic";

function formatValidUntil(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export default async function PublicAdDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const ad = await fetchPublicAdDetail(params.id);
  if (!ad) {
    notFound();
  }

  const validUntil = formatValidUntil(ad.active_until);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/catalog"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Katalog</span>
          </Link>

          <AdDetailShareButton adId={ad.id} adName={ad.name} />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {ad.image_url && isSafeHttpUrl(ad.image_url) && (
            <div className="relative w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ad.image_url.trim()}
                alt={ad.name}
                className="max-h-[420px] w-full object-cover"
              />
              <span className="absolute top-4 right-4 rounded-full bg-slate-900/75 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
                Sponsored
              </span>
            </div>
          )}

          <div className="space-y-6 p-6 sm:p-8">
            <div className="space-y-2 border-b border-slate-100 pb-5 dark:border-slate-800">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                {ad.name}
              </h1>
              {validUntil && (
                <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>Berlaku hingga {validUntil}</span>
                </div>
              )}
            </div>

            {ad.content ? (
              <SanitizedHtml html={ad.content} />
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Tidak ada deskripsi tambahan untuk promo ini.
              </p>
            )}
          </div>
        </article>
      </main>
    </div>
  );
}
