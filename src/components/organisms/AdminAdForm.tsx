"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  ImagePlus,
  Loader2,
  Save,
} from "lucide-react";
import { toast } from "react-toastify";
import imageCompression from "browser-image-compression";
import { createAdminAdAction, updateAdminAdAction } from "@/app/actions/ads";
import { uploadProductImageAction } from "@/app/actions/product";
import SanitizedHtml from "@/components/atoms/SanitizedHtml";
import { isSafeHttpUrl } from "@/lib/order-utils";
import { formatIDR } from "@/lib/utils";
import type { Ad, AdStatus } from "@/types/database";

const WysiwygEditor = dynamic(() => import("@/components/molecules/WysiwygEditor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-400">
      Memuat editor WYSIWYG...
    </div>
  ),
});

interface AdminAdFormProps {
  initialAd?: Ad | null;
}

interface AdFormState {
  name: string;
  image_url: string;
  content: string;
  status: AdStatus;
  active_from: string;
  active_until: string;
  daily_budget: string;
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getDefaultPeriod(): { from: string; until: string } {
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    from: toDatetimeLocalValue(now.toISOString()),
    until: toDatetimeLocalValue(nextWeek.toISOString()),
  };
}

export default function AdminAdForm({ initialAd }: AdminAdFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialAd?.id);

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [form, setForm] = useState<AdFormState>(() => {
    if (initialAd) {
      return {
        name: initialAd.name || "",
        image_url: initialAd.image_url || "",
        content: initialAd.content || "",
        status: initialAd.status || "draft",
        active_from: "",
        active_until: "",
        daily_budget: String(initialAd.daily_budget ?? 100000),
      };
    }
    return {
      name: "",
      image_url: "",
      content: "",
      status: "draft",
      active_from: "",
      active_until: "",
      daily_budget: "100000",
    };
  });

  // Inisialisasi nilai datetime-local di client agar tidak terjadi hydration mismatch
  useEffect(() => {
    if (initialAd) {
      setForm((prev) => ({
        ...prev,
        active_from: toDatetimeLocalValue(initialAd.active_from),
        active_until: toDatetimeLocalValue(initialAd.active_until),
      }));
    } else {
      const def = getDefaultPeriod();
      setForm((prev) => ({
        ...prev,
        active_from: prev.active_from || def.from,
        active_until: prev.active_until || def.until,
      }));
    }
  }, [initialAd]);

  const estimatedBilling = useMemo(() => {
    const budget = Number(form.daily_budget);
    if (!Number.isFinite(budget) || budget <= 0) return null;
    const from = new Date(form.active_from).getTime();
    const until = new Date(form.active_until).getTime();
    if (Number.isNaN(from) || Number.isNaN(until) || until <= from) return null;
    const days = Math.max(1, Math.ceil((until - from) / (1000 * 60 * 60 * 24)));
    return { days, total: budget * days };
  }, [form.daily_budget, form.active_from, form.active_until]);

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingBanner(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 1,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        fileType: "image/webp",
      });
      const uploadFile = new File(
        [compressed],
        `${file.name.replace(/\.[^/.]+$/, "")}.webp`,
        { type: "image/webp" }
      );
      const fd = new FormData();
      fd.append("file", uploadFile);

      const res = await uploadProductImageAction(fd);
      if (!res.success || !res.data?.url) {
        toast.error(res.error || "Gagal mengunggah gambar banner.");
        return;
      }

      setForm((prev) => ({ ...prev, image_url: res.data!.url }));
      toast.success("Gambar banner berhasil diunggah.");
    } catch {
      toast.error("Gagal memproses gambar banner.");
    } finally {
      setIsUploadingBanner(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploadingBanner) return;

    if (!form.name.trim()) {
      toast.error("Nama internal iklan wajib diisi.");
      return;
    }
    if (!form.image_url.trim()) {
      toast.error("Gambar banner wajib diunggah.");
      return;
    }
    if (!isSafeHttpUrl(form.image_url)) {
      toast.error("URL gambar banner harus diawali http:// atau https://.");
      return;
    }

    const fromDate = new Date(form.active_from);
    const untilDate = new Date(form.active_until);
    if (
      Number.isNaN(fromDate.getTime()) ||
      Number.isNaN(untilDate.getTime()) ||
      untilDate <= fromDate
    ) {
      toast.error("Tanggal selesai harus lebih besar dari tanggal mulai.");
      return;
    }

    const budget = Number(form.daily_budget);
    if (!Number.isFinite(budget) || budget <= 0) {
      toast.error("Daily budget harus lebih besar dari 0.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      image_url: form.image_url.trim(),
      content: form.content,
      status: form.status,
      active_from: fromDate.toISOString(),
      active_until: untilDate.toISOString(),
      daily_budget: budget,
    };

    setIsSaving(true);
    try {
      const res =
        isEditing && initialAd
          ? await updateAdminAdAction(initialAd.id, payload)
          : await createAdminAdAction(payload);

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan iklan.");
        setIsSaving(false);
        return;
      }

      toast.success(
        isEditing ? "Iklan berhasil diperbarui." : "Iklan baru berhasil dibuat."
      );
      router.push("/admin/ads");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/admin/ads"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Iklan</span>
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
      >
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-bold text-slate-900">
            {isEditing ? "Edit Iklan" : "Buat Iklan Baru"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Atur banner, periode tayang, budget harian, dan konten halaman detail
            WYSIWYG.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Nama Internal Iklan *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) =>
                setForm((p) => ({ ...p, name: e.target.value }))
              }
              placeholder="Mis. Promo Gawai Desember"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status
            </label>
            <select
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  status: e.target.value as AdStatus,
                }))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>
        </div>

        {/* Upload Gambar Banner */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Gambar Banner *
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
              {isUploadingBanner ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              <span>
                {isUploadingBanner ? "Mengunggah..." : "Upload Gambar Banner"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleBannerUpload}
                disabled={isUploadingBanner}
              />
            </label>
            <input
              type="url"
              value={form.image_url}
              onChange={(e) =>
                setForm((p) => ({ ...p, image_url: e.target.value }))
              }
              placeholder="https://... (otomatis terisi setelah upload)"
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Ukuran fix:{" "}
            <strong className="text-slate-700">1600 × 400 px</strong> (rasio{" "}
            <strong className="text-slate-700">4:1</strong>, min. 1200 × 300 px)
            agar tampil utuh 100% tanpa terpotong di web &amp; mobile.
          </p>
          {form.image_url && isSafeHttpUrl(form.image_url) && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.image_url.trim()}
                alt="Preview Banner"
                className="aspect-[4/1] w-full rounded-lg object-cover"
              />
            </div>
          )}
        </div>

        {/* Periode & Budget */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Mulai Tayang *
            </label>
            <input
              type="datetime-local"
              value={form.active_from}
              onChange={(e) =>
                setForm((p) => ({ ...p, active_from: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Selesai Tayang *
            </label>
            <input
              type="datetime-local"
              value={form.active_until}
              onChange={(e) =>
                setForm((p) => ({ ...p, active_until: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Daily Budget (Rp/hari) *
            </label>
            <input
              type="number"
              min={1}
              step="any"
              value={form.daily_budget}
              onChange={(e) =>
                setForm((p) => ({ ...p, daily_budget: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              required
            />
            {estimatedBilling ? (
              <p className="mt-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Estimasi {estimatedBilling.days} hari:{" "}
                <strong>{formatIDR(estimatedBilling.total)}</strong>
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-400">
                Isi budget &gt; 0 dan periode valid untuk melihat estimasi.
              </p>
            )}
          </div>
        </div>

        {/* WYSIWYG Content + Preview Toggle */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              Konten Detail Iklan (WYSIWYG)
            </label>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showPreview ? "Kembali ke Editor" : "Preview HTML"}</span>
            </button>
          </div>

          {showPreview ? (
            <div className="min-h-[260px] rounded-xl border border-slate-200 bg-slate-50 p-4">
              {form.content ? (
                <SanitizedHtml html={form.content} />
              ) : (
                <p className="text-xs text-slate-400">Belum ada konten.</p>
              )}
            </div>
          ) : (
            <WysiwygEditor
              value={form.content}
              onChange={(html) => setForm((p) => ({ ...p, content: html }))}
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Link
            href="/admin/ads"
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={isSaving || isUploadingBanner}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{isEditing ? "Simpan Perubahan" : "Simpan Iklan"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
