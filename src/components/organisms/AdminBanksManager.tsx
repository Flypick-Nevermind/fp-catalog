"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  createBankAccountAction,
  createBankAction,
  deleteBankAccountAction,
  deleteBankAction,
  listBankAccountsAction,
  listBanksAction,
  updateBankAccountAction,
  updateBankAction,
} from "@/app/actions/order-payments";
import Badge from "@/components/atoms/Badge";
import Skeleton from "@/components/atoms/Skeleton";
import type { BankAccountItem, BankItem } from "@/lib/payment-utils";

interface AdminBanksManagerProps {
  initialBanks: BankItem[];
  initialAccounts: BankAccountItem[];
}

export default function AdminBanksManager({
  initialBanks,
  initialAccounts,
}: AdminBanksManagerProps) {
  const [banks, setBanks] = useState<BankItem[]>(initialBanks);
  const [accounts, setAccounts] = useState<BankAccountItem[]>(initialAccounts);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form Bank
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankName, setBankName] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [bankDesc, setBankDesc] = useState("");
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [deletingBankId, setDeletingBankId] = useState<string | null>(null);

  // Form Rekening Bank
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accBankId, setAccBankId] = useState<string>(initialBanks[0]?.id || "");
  const [accName, setAccName] = useState("");
  const [accNumber, setAccNumber] = useState("");
  const [accIsActive, setAccIsActive] = useState(false);
  const [isSavingAcc, setIsSavingAcc] = useState(false);
  const [togglingAccId, setTogglingAccId] = useState<string | null>(null);
  const [deletingAccId, setDeletingAccId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bankById = useMemo(
    () => new Map(banks.map((b) => [b.id, b])),
    [banks]
  );

  const activeAccount = useMemo(
    () => accounts.find((a) => a.is_active) || null,
    [accounts]
  );

  const refreshAll = async () => {
    setIsRefreshing(true);
    try {
      const [banksRes, accRes] = await Promise.all([
        listBanksAction(),
        listBankAccountsAction(),
      ]);
      if (banksRes.success && banksRes.data) setBanks(banksRes.data);
      if (accRes.success && accRes.data) setAccounts(accRes.data);
    } finally {
      setIsRefreshing(false);
    }
  };

  const resetBankForm = () => {
    setEditingBankId(null);
    setBankName("");
    setBankCode("");
    setBankDesc("");
  };

  const startEditBank = (bank: BankItem) => {
    setEditingBankId(bank.id);
    setBankName(bank.bank_name);
    setBankCode(bank.bank_code);
    setBankDesc(bank.bank_desc || "");
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBank(true);
    try {
      const res = editingBankId
        ? await updateBankAction(editingBankId, {
            bank_name: bankName,
            bank_code: bankCode,
            bank_desc: bankDesc,
          })
        : await createBankAction({
            bank_name: bankName,
            bank_code: bankCode,
            bank_desc: bankDesc,
          });

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan data bank.");
        return;
      }

      toast.success(
        editingBankId ? "Data bank berhasil diperbarui." : "Bank baru ditambahkan."
      );
      resetBankForm();
      await refreshAll();
    } finally {
      setIsSavingBank(false);
    }
  };

  const handleDeleteBank = async (bank: BankItem) => {
    if (
      !window.confirm(
        `Hapus bank "${bank.bank_name} (${bank.bank_code})"? Pastikan tidak dipakai oleh rekening aktif.`
      )
    ) {
      return;
    }
    setDeletingBankId(bank.id);
    try {
      const res = await deleteBankAction(bank.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus bank.");
        return;
      }
      toast.success("Bank berhasil dihapus.");
      if (editingBankId === bank.id) resetBankForm();
      await refreshAll();
    } finally {
      setDeletingBankId(null);
    }
  };

  const resetAccForm = () => {
    setEditingAccId(null);
    setAccBankId(banks[0]?.id || "");
    setAccName("");
    setAccNumber("");
    setAccIsActive(false);
  };

  const startEditAccount = (acc: BankAccountItem) => {
    setEditingAccId(acc.id);
    setAccBankId(acc.bank_id);
    setAccName(acc.account_name);
    setAccNumber(acc.account_number);
    setAccIsActive(acc.is_active);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAcc(true);
    try {
      const res = editingAccId
        ? await updateBankAccountAction(editingAccId, {
            bank_id: accBankId,
            account_name: accName,
            account_number: accNumber,
            is_active: accIsActive,
          })
        : await createBankAccountAction({
            bank_id: accBankId,
            account_name: accName,
            account_number: accNumber,
            is_active: accIsActive,
          });

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan rekening bank.");
        return;
      }

      toast.success(
        editingAccId
          ? "Rekening bank berhasil diperbarui."
          : "Rekening bank baru ditambahkan."
      );
      resetAccForm();
      await refreshAll();
    } finally {
      setIsSavingAcc(false);
    }
  };

  const handleToggleActive = async (acc: BankAccountItem) => {
    setTogglingAccId(acc.id);
    try {
      const res = await updateBankAccountAction(acc.id, {
        is_active: !acc.is_active,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah status aktif rekening.");
        return;
      }
      toast.success(
        !acc.is_active
          ? "Rekening diaktifkan sebagai tujuan transfer utama."
          : "Rekening dinonaktifkan."
      );
      await refreshAll();
    } finally {
      setTogglingAccId(null);
    }
  };

  const handleDeleteAccount = async (acc: BankAccountItem) => {
    if (acc.is_active) {
      toast.warning(
        "Rekening sedang aktif. Nonaktifkan terlebih dahulu sebelum menghapus."
      );
      return;
    }
    if (
      !window.confirm(
        `Hapus rekening "${acc.account_name} - ${acc.account_number}"?`
      )
    ) {
      return;
    }
    setDeletingAccId(acc.id);
    try {
      const res = await deleteBankAccountAction(acc.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus rekening bank.");
        return;
      }
      toast.success("Rekening bank dihapus.");
      if (editingAccId === acc.id) resetAccForm();
      await refreshAll();
    } finally {
      setDeletingAccId(null);
    }
  };

  const handleCopyNumber = async (id: string, num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedId(id);
      toast.success("Nomor rekening disalin.");
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      toast.error("Gagal menyalin nomor rekening.");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner + Active Bank Summary */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Master Bank &amp; Rekening Pembayaran
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kelola daftar bank dan rekening penerima transfer order. Hanya 1 rekening
            yang dapat berstatus aktif sebagai tujuan transfer utama.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Highlight Rekening Aktif */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/25">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-wide text-emerald-800 uppercase dark:text-emerald-300">
                Rekening Tujuan Pembayaran Aktif
              </p>
              {activeAccount ? (
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {activeAccount.bank_name ||
                    bankById.get(activeAccount.bank_id)?.bank_name ||
                    "Bank"}{" "}
                  • {activeAccount.account_number} — a.n.{" "}
                  {activeAccount.account_name}
                </p>
              ) : (
                <p className="mt-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  Belum ada rekening yang diaktifkan. Aktifkan salah satu rekening di
                  bawah.
                </p>
              )}
            </div>
          </div>
          {activeAccount && (
            <button
              type="button"
              onClick={() =>
                handleCopyNumber(activeAccount.id, activeAccount.account_number)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/60 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
            >
              {copiedId === activeAccount.id ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Salin No. Rekening</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Master Bank (5 cols) */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Daftar Master Bank ({banks.length})
              </h3>
            </div>
          </div>

          <form
            onSubmit={handleSaveBank}
            className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {editingBankId ? "Edit Bank" : "Tambah Bank Baru"}
              </p>
              {editingBankId && (
                <button
                  type="button"
                  onClick={resetBankForm}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
                >
                  <X className="h-3 w-3" /> Batal
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nama Bank <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="cth: Bank Central Asia"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Kode <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value.toUpperCase())}
                  placeholder="BCA"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Deskripsi / Catatan
              </label>
              <input
                type="text"
                value={bankDesc}
                onChange={(e) => setBankDesc(e.target.value)}
                placeholder="Opsional (mis: Transfer BCA / Virtual Account)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingBank}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {isSavingBank ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>{editingBankId ? "Simpan Perubahan Bank" : "Tambah Bank"}</span>
            </button>
          </form>

          {isRefreshing ? (
            <div className="space-y-2">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-14 rounded-full" />
                      <Skeleton className="h-4 w-32" />
                    </div>
                    <Skeleton className="h-3 w-40" />
                  </div>
                  <div className="flex gap-1">
                    <Skeleton className="h-7 w-7 rounded-lg" />
                    <Skeleton className="h-7 w-7 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : banks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Belum ada data bank.
            </p>
          ) : (
            <ul className="space-y-2">
              {banks.map((bank) => (
                <li
                  key={bank.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="neutral" className="font-mono">
                        {bank.bank_code}
                      </Badge>
                      <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {bank.bank_name}
                      </span>
                    </div>
                    {bank.bank_desc && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {bank.bank_desc}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditBank(bank)}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      title="Edit bank"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBank(bank)}
                      disabled={deletingBankId === bank.id}
                      className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                      title="Hapus bank"
                    >
                      {deletingBankId === bank.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* RIGHT: Bank Accounts (7 cols) */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Rekening Bank Penerima ({accounts.length})
              </h3>
            </div>
          </div>

          <form
            onSubmit={handleSaveAccount}
            className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {editingAccId ? "Edit Rekening Bank" : "Tambah Rekening Baru"}
              </p>
              {editingAccId && (
                <button
                  type="button"
                  onClick={resetAccForm}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
                >
                  <X className="h-3 w-3" /> Batal
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Bank <span className="text-red-500">*</span>
                </label>
                <select
                  value={accBankId}
                  onChange={(e) => setAccBankId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                >
                  <option value="">-- Pilih Bank --</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bank_code} — {b.bank_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Atas Nama <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="cth: PT Flypick Indonesia"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nomor Rekening <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={accNumber}
                  onChange={(e) => setAccNumber(e.target.value)}
                  placeholder="1234567890"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={accIsActive}
                  onChange={(e) => setAccIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900"
                />
                <span>Jadikan rekening aktif (tujuan transfer utama)</span>
              </label>

              <button
                type="submit"
                disabled={isSavingAcc || banks.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                {isSavingAcc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {editingAccId ? "Simpan Rekening" : "Tambah Rekening"}
                </span>
              </button>
            </div>
          </form>

          {isRefreshing ? (
            <div className="space-y-2.5">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-14 rounded-full" />
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <div className="flex gap-1.5">
                    <Skeleton className="h-8 w-24 rounded-xl" />
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <Skeleton className="h-8 w-8 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : accounts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Belum ada rekening bank terdaftar.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {accounts.map((acc) => {
                const resolvedBank = bankById.get(acc.bank_id);
                const bankLabel =
                  acc.bank_code || resolvedBank?.bank_code || acc.bank_name || "BANK";
                const bankFullName =
                  acc.bank_name || resolvedBank?.bank_name || "";
                return (
                  <li
                    key={acc.id}
                    className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      acc.is_active
                        ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="neutral" className="font-mono">
                          {bankLabel}
                        </Badge>
                        {bankFullName && (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {bankFullName}
                          </span>
                        )}
                        {acc.is_active ? (
                          <Badge variant="success">Aktif</Badge>
                        ) : (
                          <Badge variant="neutral">Nonaktif</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {acc.account_number}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyNumber(acc.id, acc.account_number)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {copiedId === acc.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Salin
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        a.n.{" "}
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {acc.account_name}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(acc)}
                        disabled={togglingAccId === acc.id}
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
                          acc.is_active
                            ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                        }`}
                      >
                        {togglingAccId === acc.id ? (
                          <Loader2 className="inline h-3 w-3 animate-spin" />
                        ) : acc.is_active ? (
                          "Nonaktifkan"
                        ) : (
                          "Jadikan Aktif"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditAccount(acc)}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        title="Edit rekening"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(acc)}
                        disabled={deletingAccId === acc.id || acc.is_active}
                        className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-red-950/30"
                        title={
                          acc.is_active
                            ? "Nonaktifkan rekening terlebih dahulu sebelum menghapus"
                            : "Hapus rekening"
                        }
                      >
                        {deletingAccId === acc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
