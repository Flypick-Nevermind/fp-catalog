"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  MessageCircle,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  getWhatsAppQrAction,
  getWhatsAppStatusAction,
  logoutWhatsAppAction,
  sendWhatsAppMessageAction,
} from "@/app/actions/whatsapp";
import {
  resolveWhatsAppStateBadge,
  type WhatsAppQrInfo,
  type WhatsAppStatusInfo,
} from "@/lib/whatsapp-utils";

interface AdminWhatsAppManagerProps {
  initialStatus: WhatsAppStatusInfo | null;
  initialQr: WhatsAppQrInfo | null;
  initialError?: string | null;
}

export default function AdminWhatsAppManager({
  initialStatus,
  initialQr,
  initialError = null,
}: AdminWhatsAppManagerProps) {
  const [status, setStatus] = useState<WhatsAppStatusInfo | null>(initialStatus);
  const [qrInfo, setQrInfo] = useState<WhatsAppQrInfo | null>(initialQr);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [testTo, setTestTo] = useState("");
  const [testMessage, setTestMessage] = useState(
    "Halo, ini pesan tes dari Flypick Admin WhatsApp Gateway."
  );
  const [isSending, setIsSending] = useState(false);
  const [lastMessageId, setLastMessageId] = useState<string | null>(null);

  const refreshAll = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const [statusRes, qrRes] = await Promise.all([
        getWhatsAppStatusAction(),
        getWhatsAppQrAction(),
      ]);

      if (!statusRes.success && !qrRes.success) {
        setErrorMsg(
          statusRes.error || qrRes.error || "Gagal memuat status WhatsApp."
        );
        return;
      }

      setErrorMsg(null);
      if (statusRes.success && statusRes.data) {
        setStatus(statusRes.data);
      }
      if (qrRes.success && qrRes.data) {
        setQrInfo(qrRes.data);
      }
    } catch {
      if (!silent) {
        toast.error("Gagal terhubung ke server WhatsApp.");
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Poll otomatis setiap 5 detik selama belum logged_in agar QR scan langsung terdeteksi
  const isLoggedIn = Boolean(status?.logged_in ?? qrInfo?.logged_in);
  useEffect(() => {
    if (isLoggedIn || errorMsg) return;
    const timer = window.setInterval(() => {
      void refreshAll(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isLoggedIn, errorMsg, refreshAll]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const res = await logoutWhatsAppAction();
      if (!res.success) {
        toast.error(res.error || "Gagal memutuskan sesi WhatsApp.");
        return;
      }
      toast.success("Sesi WhatsApp berhasil diputus.");
      setConfirmLogout(false);
      setLastMessageId(null);
      await refreshAll(false);
    } catch {
      toast.error("Gagal terhubung ke server WhatsApp.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    setIsSending(true);
    setLastMessageId(null);
    try {
      const res = await sendWhatsAppMessageAction({
        to: testTo,
        message: testMessage,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal mengirim pesan WhatsApp.");
        return;
      }

      setLastMessageId(res.data?.message_id || "sent");
      toast.success("Pesan WhatsApp berhasil dikirim.");
    } catch {
      toast.error("Gagal terhubung ke server WhatsApp.");
    } finally {
      setIsSending(false);
    }
  };

  const badge = resolveWhatsAppStateBadge(
    status ??
      (qrInfo
        ? {
            connected: false,
            logged_in: qrInfo.logged_in,
            state: qrInfo.state,
          }
        : null)
  );
  const badgeClass =
    badge.tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
      : badge.tone === "warning"
      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
      : "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300";

  const activeStateText = status?.state || qrInfo?.state || "-";
  const qrImageSrc = qrInfo?.qr || null;

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Perhatian Koneksi WhatsApp Gateway</p>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Status & QR Pairing */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Koneksi Perangkat WhatsApp
                </h2>
                <p className="text-[11px] text-slate-500">
                  Pairing nomor WA toko untuk kirim pesan langsung ke customer.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void refreshAll(false)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {/* Info Status */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">Status</span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}
              >
                {badge.label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">State Server</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {activeStateText}
              </span>
            </div>
            {qrInfo?.jid && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Akun / JID Terhubung</span>
                <span className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                  {qrInfo.jid}
                </span>
              </div>
            )}
            {qrInfo?.last_error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                Error terakhir: {qrInfo.last_error}
              </div>
            )}
          </div>

          {/* Area QR atau Status Logged-In */}
          {isLoggedIn ? (
            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div className="flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold">WhatsApp Sudah Terhubung</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Anda bisa langsung mengirim pesan WhatsApp dari form tes di sebelah kanan atau tombol Kirim ke WA di Detail Order.
                  </p>
                </div>
              </div>

              {confirmLogout ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-white p-3 text-xs dark:border-red-900/50 dark:bg-slate-900">
                  <span className="font-semibold text-red-700 dark:text-red-300">
                    Putuskan sesi WhatsApp saat ini?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isLoggingOut}
                      onClick={() => void handleLogout()}
                      className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {isLoggingOut ? "Memutus..." : "Ya, Putuskan"}
                    </button>
                    <button
                      type="button"
                      disabled={isLoggingOut}
                      onClick={() => setConfirmLogout(false)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/30"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout / Putuskan WhatsApp</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center dark:border-slate-700 dark:bg-slate-800/30">
              {qrImageSrc ? (
                <>
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrImageSrc}
                      alt="QR Pairing WhatsApp"
                      className="h-56 w-56 object-contain"
                    />
                  </div>
                  <p className="mt-3 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Scan QR ini lewat WhatsApp di HP Admin
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Buka WhatsApp → Perangkat Tertaut → Tautkan Perangkat. Status akan diperbarui otomatis setiap 5 detik.
                  </p>
                </>
              ) : (
                <div className="space-y-2 py-4">
                  <QrCode className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    QR Pairing Belum Tersedia
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Klik Refresh untuk meminta QR terbaru dari server WhatsApp Gateway.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Kolom Kanan: Test Kirim Pesan */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Test Kirim Pesan WhatsApp
              </h2>
              <p className="text-[11px] text-slate-500">
                Uji pengiriman teks ke nomor customer atau grup WhatsApp.
              </p>
            </div>
          </div>

          <form onSubmit={handleSendTest} className="space-y-4 text-xs">
            <div>
              <label
                htmlFor="wa-test-to"
                className="mb-1.5 block font-semibold text-slate-700 dark:text-slate-300"
              >
                Nomor Tujuan / JID <span className="text-red-500">*</span>
              </label>
              <input
                id="wa-test-to"
                type="text"
                required
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="087787666008 / 6287787666008 / ...@g.us"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Mendukung format `08...`, `628...` (otomatis dinormalisasi), atau JID lengkap.
              </p>
            </div>

            <div>
              <label
                htmlFor="wa-test-message"
                className="mb-1.5 block font-semibold text-slate-700 dark:text-slate-300"
              >
                Isi Pesan <span className="text-red-500">*</span>
              </label>
              <textarea
                id="wa-test-message"
                rows={5}
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                placeholder="Tulis pesan tes WhatsApp..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {!isLoggedIn && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                Perangkat WhatsApp belum login. Scan QR di sebelah kiri terlebih dahulu sebelum mengirim pesan.
              </p>
            )}

            {lastMessageId && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                Pesan terkirim! ID: <span className="font-mono font-semibold">{lastMessageId}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{isSending ? "Mengirim..." : "Kirim Pesan Tes"}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
