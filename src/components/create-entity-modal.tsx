"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { TaxStatus, TaxpayerType } from "@/types/domain";
import { useEntityWorkspace } from "./entity-context";

export function CreateEntityModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createEntity } = useEntityWorkspace();
  const [name, setName] = useState("");
  const [taxStatus, setTaxStatus] = useState<TaxStatus>("NON_PKP");
  const [taxpayerType, setTaxpayerType] = useState<TaxpayerType>("ORANG_PRIBADI");
  const [businessType, setBusinessType] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await createEntity({
        name,
        taxStatus,
        taxpayerType,
        businessType,
      });
      setName("");
      setBusinessType("");
      setTaxStatus("NON_PKP");
      setTaxpayerType("ORANG_PRIBADI");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat Entitas");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-entity-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="create-entity-title"
              className="text-lg font-semibold text-slate-900"
            >
              Tambah Entitas UMKM
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Daftar Akun standar SAK EMKM dan Periode Akuntansi terbuka akan
              dibuat otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="entity-name-input"
              className="block text-sm font-medium text-slate-700"
            >
              Nama Entitas
            </label>
            <input
              id="entity-name-input"
              data-testid="entity-name-input"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Toko Kue Harapan (Demo)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="entity-tax-status"
                className="block text-sm font-medium text-slate-700"
              >
                Status Pajak
              </label>
              <select
                id="entity-tax-status"
                data-testid="entity-tax-status-select"
                value={taxStatus}
                onChange={(e) => {
                  const val = e.target.value as TaxStatus;
                  setTaxStatus(val);
                  if (val === "PKP") setTaxpayerType("BADAN");
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="NON_PKP">Non-PKP (PPh Final 0,5%)</option>
                <option value="PKP">PKP (PPN Masukan/Keluaran)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="entity-taxpayer-type"
                className="block text-sm font-medium text-slate-700"
              >
                Wajib Pajak
              </label>
              <select
                id="entity-taxpayer-type"
                value={taxpayerType}
                onChange={(e) => setTaxpayerType(e.target.value as TaxpayerType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="ORANG_PRIBADI">Orang Pribadi</option>
                <option value="BADAN">Badan (CV / PT)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="entity-business-type"
              className="block text-sm font-medium text-slate-700"
            >
              Bidang Usaha
            </label>
            <input
              id="entity-business-type"
              type="text"
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              placeholder="Contoh: Kuliner / F&B, Perdagangan, Jasa"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="submit-create-entity"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting ? "Menyimpan..." : "Buat Entitas"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
