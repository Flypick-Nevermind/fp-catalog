"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Split, X } from "lucide-react";
import { toast } from "react-toastify";
import { processPartialOrderPaymentAction } from "@/app/actions/order-payments";
import type {
  BankAccountItem,
  OrderPaymentItem,
  OrderPaymentTypeItem,
} from "@/lib/payment-utils";
import { formatIDR } from "@/lib/utils";

interface PartialPaymentModalProps {
  payment: OrderPaymentItem;
  paymentTypes: OrderPaymentTypeItem[];
  bankAccounts: BankAccountItem[];
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export default function PartialPaymentModal({
  payment,
  paymentTypes,
  bankAccounts,
  onClose,
  onSuccess,
}: PartialPaymentModalProps) {
  const defaultTypeId = useMemo(() => {
    if (payment.order_payment_type_id) return payment.order_payment_type_id;
    const byLabel = paymentTypes.find(
      (pt) =>
        pt.payment_type.toLowerCase() ===
        (payment.payment_type_label || "").trim().toLowerCase()
    );
    return byLabel?.id || paymentTypes[0]?.id || "";
  }, [payment, paymentTypes]);

  const defaultBankAccountId = useMemo(() => {
    if (payment.bank_account_id) return payment.bank_account_id;
    const byAccount = bankAccounts.find(
      (acc) => acc.account_number === payment.account_number
    );
    return (
      byAccount?.id ||
      bankAccounts.find((a) => a.is_active)?.id ||
      bankAccounts[0]?.id ||
      ""
    );
  }, [payment, bankAccounts]);

  const [paymentTypeId, setPaymentTypeId] = useState(defaultTypeId);
  const [bankAccountId, setBankAccountId] = useState(defaultBankAccountId);
  const [receivedAmount, setReceivedAmount] = useState("");
  const [createRemainingBill, setCreateRemainingBill] = useState(true);
  const [customNote, setCustomNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const numericReceived = Math.trunc(Number(receivedAmount) || 0);
  const remainingPreview =
    numericReceived > 0 && numericReceived < payment.amount
      ? payment.amount - numericReceived
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await processPartialOrderPaymentAction({
        paymentId: payment.id,
        orderId: payment.order_id,
        orderPaymentTypeId: paymentTypeId,
        bankAccountId,
        originalAmount: payment.amount,
        receivedAmount: numericReceived,
        imageUrl: payment.image_url,
        rejectNote: customNote || undefined,
        createRemainingBill,
      });

      if (!res.success || !res.data) {
        toast.error(res.error || "Gagal memproses pembayaran parsial.");
        return;
      }

      toast.success(
        res.data.autoApproved
          ? "Pembayaran parsial berhasil dipecah, dana masuk disetujui, dan tagihan sisa dibuat."
          : "Pembayaran parsial dibuat. Unggah ulang bukti jika status tagihan parsial masih Menunggu Pembayaran."
      );
      onClose();
      await onSuccess();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Split className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Helper Pembayaran Parsial (Kurang Bayar)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            Tagihan Awal: {payment.payment_type_label || "Tagihan Order"} —{" "}
            <span className="font-extrabold">{formatIDR(payment.amount)}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Tagihan awal akan ditandai <strong>Ditolak</strong> agar riwayat
            tetap terjaga, lalu otomatis dibuatkan tagihan sebesar dana yang
            diterima (disetujui) dan tagihan sisa.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Nominal Dana Diterima (Rp) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, payment.amount - 1)}
              value={receivedAmount}
              onChange={(e) => setReceivedAmount(e.target.value)}
              placeholder={`cth: ${Math.max(1, Math.floor(payment.amount / 2))}`}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              required
            />
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/25">
            <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
              Sisa Tagihan Baru
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-indigo-900 dark:text-white">
              {remainingPreview !== null ? formatIDR(remainingPreview) : "-"}
            </p>
          </div>
        </div>

        {(!payment.order_payment_type_id || !payment.bank_account_id) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Tipe Pembayaran <span className="text-red-500">*</span>
              </label>
              <select
                value={paymentTypeId}
                onChange={(e) => setPaymentTypeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              >
                <option value="">-- Pilih Tipe --</option>
                {paymentTypes.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.payment_type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Rekening Tujuan <span className="text-red-500">*</span>
              </label>
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                required
              >
                <option value="">-- Pilih Rekening --</option>
                {bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.bank_code || acc.bank_name || "BANK"} •{" "}
                    {acc.account_number}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Catatan Penolakan Tagihan Awal (Opsional)
          </label>
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Kosongkan untuk catatan otomatis sistem..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={createRemainingBill}
            onChange={(e) => setCreateRemainingBill(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900"
          />
          <span>Otomatis buat tagihan sisa untuk kekurangan bayar</span>
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting || remainingPreview === null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Proses Pembayaran Parsial</span>
          </button>
        </div>
      </form>
    </div>
  );
}
