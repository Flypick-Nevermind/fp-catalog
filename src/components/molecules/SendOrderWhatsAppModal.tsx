"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { toast } from "react-toastify";
import { sendWhatsAppMessageAction } from "@/app/actions/whatsapp";

interface SendOrderWhatsAppModalProps {
  isOpen: boolean;
  initialPhone: string;
  initialMessage: string;
  customerName: string;
  orderCode: string;
  onClose: () => void;
}

export default function SendOrderWhatsAppModal({
  isOpen,
  initialPhone,
  initialMessage,
  customerName,
  orderCode,
  onClose,
}: SendOrderWhatsAppModalProps) {
  const [to, setTo] = useState(initialPhone);
  const [message, setMessage] = useState(initialMessage);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsQrSetup, setNeedsQrSetup] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTo(initialPhone);
    setMessage(initialMessage);
    setErrorMsg(null);
    setNeedsQrSetup(false);
  }, [isOpen, initialPhone, initialMessage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;
    setIsSending(true);
    setErrorMsg(null);
    setNeedsQrSetup(false);

    try {
      const res = await sendWhatsAppMessageAction({ to, message });
      if (!res.success) {
        const msg = res.error || "Gagal mengirim pesan WhatsApp.";
        setErrorMsg(msg);
        if (res.status === 409) {
          setNeedsQrSetup(true);
        }
        toast.error(msg);
        return;
      }

      toast.success(`Rincian order ${orderCode} berhasil dikirim ke WhatsApp ${customerName}.`);
      onClose();
    } catch {
      const msg = "Gagal terhubung ke server WhatsApp Gateway.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kirim Rincian ke WhatsApp Customer"
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Kirim Rincian via WhatsApp ({orderCode})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kirim WhatsApp"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5 text-xs">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <p className="font-semibold">{errorMsg}</p>
              {needsQrSetup && (
                <Link
                  href="/admin/whatsapp"
                  onClick={onClose}
                  className="mt-1.5 inline-block font-semibold underline underline-offset-2"
                >
                  Buka Pengaturan &rarr; WhatsApp untuk scan QR
                </Link>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="wa-order-to"
              className="mb-1 block font-semibold text-slate-700 dark:text-slate-300"
            >
              Nomor WhatsApp Tujuan <span className="text-red-500">*</span>
            </label>
            <input
              id="wa-order-to"
              type="text"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="08... / 628..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="wa-order-message"
              className="mb-1 block font-semibold text-slate-700 dark:text-slate-300"
            >
              Isi Pesan (Bisa diedit sebelum kirim) <span className="text-red-500">*</span>
            </label>
            <textarea
              id="wa-order-message"
              rows={10}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{isSending ? "Mengirim..." : "Kirim ke WhatsApp"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
