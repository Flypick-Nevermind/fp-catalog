"use client";

import React from "react";
import { AlertTriangle, ShoppingBag } from "lucide-react";
import {
  estimateIdrFromYuan,
  type OrderItemPricingMode,
} from "@/lib/order-utils";
import { formatIDR } from "@/lib/utils";

interface OrderItemPriceFieldsProps {
  pricingMode: OrderItemPricingMode;
  yuanPrice: string;
  unitPrice: string;
  activeYuanRate: number | null;
  onChangePricingMode: (mode: OrderItemPricingMode) => void;
  onChangeYuanPrice: (value: string) => void;
  onChangeUnitPrice: (value: string) => void;
  onOpenCatalogPicker: () => void;
}

export default function OrderItemPriceFields({
  pricingMode,
  yuanPrice,
  unitPrice,
  activeYuanRate,
  onChangePricingMode,
  onChangeYuanPrice,
  onChangeUnitPrice,
  onOpenCatalogPicker,
}: OrderItemPriceFieldsProps) {
  const numericYuan = Number(yuanPrice);
  const hasValidRate =
    typeof activeYuanRate === "number" &&
    Number.isFinite(activeYuanRate) &&
    activeYuanRate > 0;
  const previewIdr = estimateIdrFromYuan(numericYuan, activeYuanRate);

  return (
    <div className="space-y-2.5 sm:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onChangePricingMode("cny")}
            className={`rounded-md px-2 py-0.5 transition ${
              pricingMode === "cny"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            CNY (Request)
          </button>
          <button
            type="button"
            onClick={() => onChangePricingMode("idr")}
            className={`rounded-md px-2 py-0.5 transition ${
              pricingMode === "idr"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            IDR (Katalog)
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCatalogPicker}
          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-100 dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-950/70"
        >
          <ShoppingBag className="h-3 w-3" />
          <span>Ambil dari Katalog</span>
        </button>
      </div>

      {pricingMode === "cny" ? (
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Harga Yuan (¥) <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              value={yuanPrice}
              onChange={(e) => onChangeYuanPrice(e.target.value)}
              placeholder="mis. 100"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div
              aria-label="Preview harga satuan IDR"
              className="flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800/70"
            >
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Estimasi IDR
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                {hasValidRate ? formatIDR(previewIdr) : "-"}
              </span>
            </div>
          </div>
          {!hasValidRate && (
            <p className="flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Kurs Yuan aktif belum tersedia — cek /admin/yuan-rates atau pilih mode IDR.
              </span>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Harga Satuan (IDR) <span className="text-red-500">*</span>
            </label>
            <span className="text-[10px] font-medium text-slate-400">
              Yuan: - (Baris IDR)
            </span>
          </div>
          <input
            type="number"
            min={0}
            step={1}
            required
            value={unitPrice}
            onChange={(e) => onChangeUnitPrice(e.target.value)}
            placeholder="Nominal IDR"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
      )}
    </div>
  );
}
