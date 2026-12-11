"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Loader2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  createPriceRuleAction,
  deletePriceRuleAction,
  updatePriceRuleAction,
} from "@/app/actions/price-rules";
import {
  findBandOverlap,
  simulateDisplayPrice,
} from "@/lib/price-rules-utils";
import { formatIDR } from "@/lib/utils";
import {
  PriceRule,
  PriceRuleFormulaType,
  ProductClass,
} from "@/types/database";

interface AdminPriceRulesManagerProps {
  initialClasses: ProductClass[];
  initialRules: PriceRule[];
  initialClassId?: string;
  initialError?: string | null;
}

const FORMULA_META: Record<
  PriceRuleFormulaType,
  { label: string; short: string; hint: string }
> = {
  floor: {
    label: "Floor",
    short: "Floor",
    hint: "Floor: harga dasar di bawah nilai ini dinaikkan ke nilai ini.",
  },
  add_flat: {
    label: "+ Rp",
    short: "+ Rp",
    hint: "+ Rp: menambahkan nominal tetap ke harga dasar.",
  },
  add_percent: {
    label: "+ %",
    short: "+ %",
    hint: "+ %: menambahkan persentase dari harga dasar (10 = 10%).",
  },
};

export default function AdminPriceRulesManager({
  initialClasses,
  initialRules,
  initialClassId,
  initialError,
}: AdminPriceRulesManagerProps) {
  const router = useRouter();

  const defaultClassId = useMemo(() => {
    if (
      initialClassId &&
      initialClasses.some((c) => c.id === initialClassId || c.code === initialClassId)
    ) {
      const matched = initialClasses.find(
        (c) => c.id === initialClassId || c.code === initialClassId
      );
      return matched?.id ?? "";
    }
    return initialClasses[0]?.id ?? "";
  }, [initialClassId, initialClasses]);

  const [selectedClassId, setSelectedClassId] = useState<string>(defaultClassId);
  const [rules, setRules] = useState<PriceRule[]>(initialRules);

  useEffect(() => {
    setRules(initialRules);
  }, [initialRules]);

  // Form state (create or edit)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [formulaType, setFormulaType] = useState<PriceRuleFormulaType>("floor");
  const [value, setValue] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Toggling / deleting state
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);
  const [deletingRule, setDeletingRule] = useState<PriceRule | null>(null);

  // Live simulation state
  const [simBaseInput, setSimBaseInput] = useState<string>("8000");
  const [presets, setPresets] = useState<number[]>([
    8000, 12000, 30000, 60000, 150000,
  ]);

  const classMap = useMemo(
    () => new Map(initialClasses.map((c) => [c.id, c])),
    [initialClasses]
  );

  const classRules = useMemo(() => {
    return rules
      .filter((r) => !selectedClassId || r.class_id === selectedClassId)
      .slice()
      .sort((a, b) => (a.price_min ?? 0) - (b.price_min ?? 0));
  }, [rules, selectedClassId]);

  const parsedMin = priceMin === "" ? null : Number(priceMin);
  const parsedMax = priceMax === "" ? null : Number(priceMax);
  const parsedValue = Number(value);

  const overlapWarning = useMemo(() => {
    if (!selectedClassId) return null;
    if (
      parsedMin !== null &&
      parsedMax !== null &&
      Number.isFinite(parsedMin) &&
      Number.isFinite(parsedMax) &&
      parsedMin > parsedMax
    ) {
      return null;
    }
    return findBandOverlap(
      classRules,
      name || value || priceMin || priceMax
        ? {
            id: editingRuleId ?? undefined,
            price_min: parsedMin,
            price_max: parsedMax,
            enabled,
          }
        : undefined
    );
  }, [
    selectedClassId,
    classRules,
    editingRuleId,
    name,
    value,
    priceMin,
    priceMax,
    parsedMin,
    parsedMax,
    enabled,
  ]);

  const simBase =
    simBaseInput.trim() === "" ? null : Number(simBaseInput.trim());
  const simResult = useMemo(() => {
    if (simBase === null || !Number.isFinite(simBase) || simBase < 0) {
      return null;
    }
    return simulateDisplayPrice(simBase, classRules);
  }, [simBase, classRules]);

  const resetForm = () => {
    setEditingRuleId(null);
    setName("");
    setPriceMin("");
    setPriceMax("");
    setFormulaType("floor");
    setValue("");
    setEnabled(true);
    setFormError(null);
  };

  const startEdit = (rule: PriceRule) => {
    setSelectedClassId(rule.class_id);
    setEditingRuleId(rule.id);
    setName(rule.name);
    setPriceMin(
      rule.price_min !== null && rule.price_min !== undefined
        ? String(rule.price_min)
        : ""
    );
    setPriceMax(
      rule.price_max !== null && rule.price_max !== undefined
        ? String(rule.price_max)
        : ""
    );
    setFormulaType(rule.formula_type);
    setValue(String(rule.value));
    setEnabled(rule.enabled);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (!selectedClassId) {
      setFormError("Pilih klasifikasi produk terlebih dahulu.");
      return;
    }
    if (!name.trim()) {
      setFormError("Label rule wajib diisi.");
      return;
    }
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      setFormError("Nilai formula harus lebih dari 0.");
      return;
    }
    if (
      parsedMin !== null &&
      parsedMax !== null &&
      parsedMin > parsedMax
    ) {
      setFormError("Band harga tidak valid: min harus <= max.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        class_id: selectedClassId,
        name: name.trim(),
        price_min: parsedMin,
        price_max: parsedMax,
        formula_type: formulaType,
        value: parsedValue,
        enabled,
      };

      const res = editingRuleId
        ? await updatePriceRuleAction(editingRuleId, payload)
        : await createPriceRuleAction(payload);

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan aturan harga.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      if (res.data?.id) {
        const savedRule = res.data;
        setRules((prev) =>
          editingRuleId
            ? prev.map((r) => (r.id === editingRuleId ? savedRule : r))
            : [...prev, savedRule]
        );
      }

      toast.success(
        editingRuleId
          ? "Aturan harga berhasil diperbarui."
          : "Aturan harga baru berhasil ditambahkan."
      );
      resetForm();
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (rule: PriceRule) => {
    if (busyRuleId) return;
    setBusyRuleId(rule.id);
    try {
      const res = await updatePriceRuleAction(rule.id, {
        enabled: !rule.enabled,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah status rule.");
        return;
      }
      setRules((prev) =>
        prev.map((r) =>
          r.id === rule.id
            ? res.data ?? { ...r, enabled: !rule.enabled }
            : r
        )
      );
      toast.success(
        !rule.enabled ? "Rule diaktifkan." : "Rule dinonaktifkan."
      );
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingRule || busyRuleId) return;
    setBusyRuleId(deletingRule.id);
    try {
      const res = await deletePriceRuleAction(deletingRule.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus rule.");
        return;
      }
      if (editingRuleId === deletingRule.id) resetForm();
      setRules((prev) => prev.filter((r) => r.id !== deletingRule.id));
      setDeletingRule(null);
      toast.success("Rule berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setBusyRuleId(null);
    }
  };

  const addPreset = () => {
    if (
      simBase !== null &&
      Number.isFinite(simBase) &&
      simBase > 0 &&
      !presets.includes(simBase)
    ) {
      setPresets((prev) => [...prev, simBase].sort((a, b) => a - b));
    }
  };

  const selectedClass = classMap.get(selectedClassId);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-slate-700" />
            <h1 className="text-lg font-bold text-slate-900">
              Pricing Rules (Harga Jual)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Atur markup atau harga minimum (<code className="rounded bg-slate-100 px-1 py-0.5">display_price</code>) per klasifikasi berdasarkan band harga base IDR. Sekali jalan, tidak berantai.
          </p>
        </div>

        <Link
          href="/admin/product-classes"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <span>Kelola Klasifikasi</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {initialError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{initialError}</span>
        </div>
      )}

      {initialClasses.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <p className="text-sm font-semibold text-amber-900">
            Belum ada klasifikasi produk
          </p>
          <p className="mt-1 text-xs text-amber-700">
            Buat minimal satu klasifikasi produk terlebih dahulu sebelum menambahkan pricing rule.
          </p>
          <Link
            href="/admin/product-classes"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Buat Klasifikasi Produk</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Form Input Rule */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {editingRuleId ? "Edit Aturan Harga" : "Tambah Aturan Harga"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  1 form = 1 rule pada klasifikasi terpilih
                </p>
              </div>
              {editingRuleId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Batal Edit</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Klasifikasi
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  required
                >
                  <option value="">— Pilih klasifikasi —</option>
                  {initialClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Label Rule
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="mis. Floor snack murah < 10rb"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Band Harga Base (IDR)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      min
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={priceMin}
                      onChange={(e) => setPriceMin(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-10 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      max
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={priceMax}
                      onChange={(e) => setPriceMax(e.target.value)}
                      placeholder="∞"
                      className="w-full rounded-xl border border-slate-300 py-2 pl-11 pr-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Min kosong = dari 0 · Max kosong = tanpa batas.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Formula
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["floor", "add_flat", "add_percent"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormulaType(f)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        formulaType === f
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {FORMULA_META[f].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nilai
                </label>
                <div className="relative">
                  {formulaType !== "add_percent" && (
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      Rp
                    </span>
                  )}
                  <input
                    type="number"
                    min={1}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={formulaType === "add_percent" ? "10" : "10000"}
                    className={`w-full rounded-xl border border-slate-300 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none ${
                      formulaType === "add_percent" ? "pl-3 pr-9" : "pl-9 pr-3"
                    }`}
                    required
                  />
                  {formulaType === "add_percent" && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      %
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {FORMULA_META[formulaType].hint}
                </p>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>Aktifkan rule ini (enabled)</span>
              </label>

              {overlapWarning && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <b>Overlap terdeteksi:</b> “{overlapWarning[0].name}” &amp; “
                    {overlapWarning[1].name}” bertumpuk mulai{" "}
                    <b>{formatIDR(overlapWarning[2])}</b>. Backend akan menolak
                    dengan <code>409</code>.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {editingRuleId ? "Simpan Perubahan Rule" : "Simpan Rule Baru"}
                </span>
              </button>
            </form>
          </div>

          {/* Live Simulation Panel */}
          <div className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Calculator className="h-4 w-4 text-slate-600" />
                  <span>Live Simulation</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Simulasi perhitungan harga jual untuk klasifikasi{" "}
                  <b>{selectedClass ? selectedClass.name : "terpilih"}</b>
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Base Harga Produk (IDR)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={simBaseInput}
                  onChange={(e) => setSimBaseInput(e.target.value)}
                  placeholder="mis. 8000"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addPreset}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  + Preset
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSimBaseInput(String(p))}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      simBase === p
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {formatIDR(p)}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                display_price (hasil simulasi)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {simResult ? formatIDR(simResult.out) : "—"}
              </div>
              <div className="mt-1.5 text-xs text-slate-600">
                {!simResult ? (
                  "Masukkan angka base harga untuk melihat simulasi."
                ) : simResult.via ? (
                  <>
                    Base {formatIDR(simBase!)} → kena rule{" "}
                    <b className="text-slate-900">“{simResult.via.name}”</b> (
                    {FORMULA_META[simResult.via.formula_type].short}) ·{" "}
                    {simResult.detail}
                  </>
                ) : classRules.filter((r) => r.enabled).length === 0 ? (
                  <>
                    Belum ada rule aktif untuk klasifikasi ini (harga base{" "}
                    {formatIDR(simBase!)} tampil apa adanya).
                  </>
                ) : (
                  <>
                    Base {formatIDR(simBase!)} → di luar band rule aktif yang
                    ada (harga base apa adanya).
                  </>
                )}
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-slate-500">
              <li>
                • <b>Gap band</b> (tidak ada rule pada rentang tertentu) = harga
                base apa adanya.
              </li>
              <li>
                • <b>Sekali jalan</b>: semua rule dinilai dari harga base asal,
                tidak berantai ke rule berikutnya.
              </li>
              <li>
                • <b>Produk tanpa klasifikasi</b>: rules dilewati, harga jual
                sama dengan base.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Rules Table */}
      {initialClasses.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Rules{" "}
                {selectedClass ? `— ${selectedClass.name}` : ""}
              </h2>
              <p className="text-[11px] text-slate-500">
                Total {classRules.length} rule pada klasifikasi ini
              </p>
            </div>
          </div>

          {classRules.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada rule untuk klasifikasi ini. Tambahkan lewat form di atas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Label Rule</th>
                    <th className="px-5 py-3">Band (Min – Max)</th>
                    <th className="px-5 py-3">Formula</th>
                    <th className="px-5 py-3">Nilai</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classRules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          disabled={busyRuleId === rule.id}
                          onClick={() => handleToggleEnabled(rule)}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            rule.enabled
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          {rule.enabled ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900">
                        {rule.name}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                        {formatIDR(rule.price_min ?? 0)} –{" "}
                        {rule.price_max !== null && rule.price_max !== undefined
                          ? formatIDR(rule.price_max)
                          : "∞"}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                        {FORMULA_META[rule.formula_type]?.short ??
                          rule.formula_type}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                        {rule.formula_type === "add_percent"
                          ? `${rule.value}%`
                          : formatIDR(rule.value)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(rule)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRule(rule)}
                            className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deletingRule && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Hapus Pricing Rule?
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Yakin ingin menghapus rule{" "}
              <span className="font-semibold text-slate-900">
                {deletingRule.name}
              </span>
              ?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingRule(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyRuleId === deletingRule.id}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyRuleId === deletingRule.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
