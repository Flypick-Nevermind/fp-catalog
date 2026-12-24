"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderExternalOut,
  addOrderExternalAction,
  reverseOrderExternalAction,
} from "@/app/actions/orders";
import Badge from "@/components/atoms/Badge";
import {
  EXTERNAL_COST_PRESETS,
  calculateExternalRemainingMap,
  groupLinesWithReversals,
} from "@/lib/order-utils";
import { formatIDR } from "@/lib/utils";

interface OrderExternalSectionProps {
  orderId: string;
  externals: OrderExternalOut[];
  isVoided: boolean;
  onUpdated: () => Promise<void>;
}

export default function OrderExternalSection({
  orderId,
  externals,
  isVoided,
  onUpdated,
}: OrderExternalSectionProps) {
  const [showAddExt, setShowAddExt] = useState(false);
  const [extDesc, setExtDesc] = useState("");
  const [extPrice, setExtPrice] = useState("0");
  const [isAddingExt, setIsAddingExt] = useState(false);

  const [reversingExt, setReversingExt] = useState<OrderExternalOut | null>(
    null
  );
  const [reverseExtPrice, setReverseExtPrice] = useState("");
  const [isReversingExt, setIsReversingExt] = useState(false);

  const extRemainingMap = useMemo(
    () => calculateExternalRemainingMap(externals),
    [externals]
  );

  const groupedExternals = useMemo(
    () =>
      groupLinesWithReversals(externals, {
        getSignedAmount: (row) => row.price,
        getTargetId: (row) => row.reverses_line_id,
      }),
    [externals]
  );

  const reversingMaxPrice = reversingExt
    ? extRemainingMap.get(reversingExt.id) ?? 0
    : 0;

  const handleAddExt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingExt) return;
    setIsAddingExt(true);
    try {
      const res = await addOrderExternalAction(orderId, {
        deskripsi: extDesc,
        price: Number(extPrice),
      });

      if (!res.success) {
        toast.error(res.error || "Gagal menambahkan biaya external.");
        return;
      }

      toast.success("Biaya external berhasil ditambahkan.");
      setExtDesc("");
      setExtPrice("0");
      setShowAddExt(false);
      await onUpdated();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsAddingExt(false);
    }
  };

  const handleConfirmReverseExt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingExt || isReversingExt) return;

    const maxPrice = extRemainingMap.get(reversingExt.id) ?? 0;
    const priceNum = Math.trunc(Number(reverseExtPrice));
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > maxPrice) {
      toast.error(
        `Nominal reversal harus antara 1 dan ${formatIDR(maxPrice)}.`
      );
      return;
    }

    setIsReversingExt(true);
    try {
      const res = await reverseOrderExternalAction(orderId, {
        reverses_line_id: reversingExt.id,
        price: priceNum,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal melakukan reversal biaya external.");
        return;
      }

      toast.success(
        `Reversal biaya "${reversingExt.deskripsi}" berhasil dicatat.`
      );
      setReversingExt(null);
      setReverseExtPrice("");
      await onUpdated();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsReversingExt(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Biaya External / Ongkir — Pembayaran 2 ({externals.length})
          </h2>
          <p className="text-[11px] text-slate-500">
            Ongkir China–Indonesia, packing, asuransi, dll.
          </p>
        </div>
        {!isVoided && (
          <button
            type="button"
            onClick={() => setShowAddExt((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Biaya</span>
          </button>
        )}
      </div>

      {showAddExt && !isVoided && (
        <form
          onSubmit={handleAddExt}
          className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500">
              Pilih cepat:
            </span>
            {EXTERNAL_COST_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setExtDesc(preset)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-500"
              >
                + {preset}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              required
              value={extDesc}
              onChange={(e) => setExtDesc(e.target.value)}
              placeholder="Deskripsi biaya (mis. Ongkir China - Indonesia) *"
              className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="number"
              min={0}
              step={1}
              required
              value={extPrice}
              onChange={(e) => setExtPrice(e.target.value)}
              placeholder="Nominal IDR"
              className="w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={isAddingExt}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isAddingExt && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan</span>
            </button>
            <button
              type="button"
              disabled={isAddingExt}
              onClick={() => setShowAddExt(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {reversingExt && !isVoided && reversingMaxPrice > 0 && (
        <form
          onSubmit={handleConfirmReverseExt}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/70 px-5 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30"
        >
          <div>
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              Reversal Biaya: {reversingExt.deskripsi}
            </span>
            <span className="ml-2 text-amber-700 dark:text-amber-300">
              (Maks: {formatIDR(reversingMaxPrice)})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={reversingMaxPrice}
              step={1}
              required
              value={reverseExtPrice}
              onChange={(e) => setReverseExtPrice(e.target.value)}
              className="w-36 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs dark:border-amber-800 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={isReversingExt}
              className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isReversingExt ? "Memproses..." : "Kirim Reversal"}
            </button>
            <button
              type="button"
              disabled={isReversingExt}
              onClick={() => setReversingExt(null)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {externals.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500">
          Tidak ada biaya external.
        </div>
      ) : (
        <ul className="text-xs">
          {groupedExternals.map((entry, idx) => {
            const {
              row: ext,
              isReversal,
              isGroupedChild,
              originalRowNumber,
              reversedTotal: reversedPrice,
              targetLabel,
            } = entry;
            const remaining = extRemainingMap.get(ext.id) ?? 0;
            const isFullyReversed =
              !isReversal && reversedPrice > 0 && remaining === 0;
            const showTopBorder = idx > 0 && !isGroupedChild;

            return (
              <li
                key={ext.id}
                className={`flex flex-wrap items-center justify-between gap-3 ${
                  isGroupedChild ? "pr-5 pb-3 pt-1.5 pl-10" : "px-5 py-3"
                } ${
                  showTopBorder
                    ? "border-t border-slate-100 dark:border-slate-800"
                    : ""
                } ${isReversal ? "bg-amber-50/45 dark:bg-amber-950/20" : ""}`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isReversal && originalRowNumber && (
                      <span className="font-mono text-[10px] font-semibold text-slate-400">
                        #{originalRowNumber}
                      </span>
                    )}
                    {isGroupedChild ? (
                      <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        ↳ Koreksi / Reversal
                      </span>
                    ) : (
                      <span
                        className={`font-medium ${
                          isFullyReversed
                            ? "text-slate-400 line-through dark:text-slate-500"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {ext.deskripsi}
                      </span>
                    )}
                    {isReversal && (
                      <Badge variant="warning" className="text-[10px] font-bold">
                        REVERSAL
                      </Badge>
                    )}
                    {!isReversal && reversedPrice > 0 && (
                      <span
                        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          isFullyReversed
                            ? "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-950/30 dark:text-red-300 dark:ring-red-900/50"
                            : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900/50"
                        }`}
                      >
                        {isFullyReversed
                          ? "Dibatalkan penuh"
                          : `Dikoreksi ${formatIDR(reversedPrice)} · Sisa ${formatIDR(remaining)}`}
                      </span>
                    )}
                  </div>
                  {isReversal && !isGroupedChild && targetLabel && (
                    <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      ↳ {targetLabel}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-semibold ${
                      ext.price < 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {formatIDR(ext.price)}
                  </span>
                  {!isVoided && !isReversal && remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setReversingExt(ext);
                        setReverseExtPrice(String(remaining));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reversal</span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {externals.length > 0 && (
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-5 py-3 text-xs font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-800/60 dark:text-white">
          <span>Subtotal Pembayaran 2 (Ongkir &amp; External)</span>
          <span>
            {formatIDR(externals.reduce((sum, ext) => sum + ext.price, 0))}
          </span>
        </div>
      )}
    </div>
  );
}
