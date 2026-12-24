"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, Info } from "lucide-react";
import type { TaxStatus, TaxpayerType } from "@/types/domain";
import { useEntityWorkspace } from "./entity-context";
import { ResponsiveSheet } from "./ui/responsive-sheet";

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
  const [taxpayerType, setTaxpayerType] =
    useState<TaxpayerType>("ORANG_PRIBADI");
  const [businessType, setBusinessType] = useState("");
  const [seedSampleData, setSeedSampleData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClose() {
    setError(null);
    onClose();
  }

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
        seedSampleData,
      });
      setName("");
      setBusinessType("");
      setSeedSampleData(false);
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
    <ResponsiveSheet
      open={open}
      onClose={handleClose}
      title="Tambah Entitas UMKM"
      description="Daftar Akun standar SAK EMKM dan Periode Akuntansi terbuka akan dibuat otomatis."
      maxWidthClass="max-w-[500px]"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="entity-name-input"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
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
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="entity-tax-status"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Status Pajak
            </label>
            <div className="relative flex items-center">
              <select
                id="entity-tax-status"
                data-testid="entity-tax-status-select"
                value={taxStatus}
                onChange={(e) => {
                  const val = e.target.value as TaxStatus;
                  setTaxStatus(val);
                  if (val === "PKP") setTaxpayerType("BADAN");
                }}
                className="w-full cursor-pointer appearance-none whitespace-nowrap rounded-lg border border-[#747775] bg-[#FFFFFF] py-[13px] pr-9 pl-3 text-[14px] leading-5 text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:py-[10px] lg:text-[13px] lg:leading-5"
              >
                <option value="NON_PKP">Non-PKP (PPh Final 0,5%)</option>
                <option value="PKP">PKP (PPN Masukan/Keluaran)</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="entity-taxpayer-type"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Wajib Pajak
            </label>
            <div className="relative flex items-center">
              <select
                id="entity-taxpayer-type"
                data-testid="entity-taxpayer-type-select"
                value={taxpayerType}
                onChange={(e) =>
                  setTaxpayerType(e.target.value as TaxpayerType)
                }
                className="w-full cursor-pointer appearance-none whitespace-nowrap rounded-lg border border-[#747775] bg-[#FFFFFF] py-[13px] pr-9 pl-3 text-[14px] leading-5 text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:py-[10px] lg:text-[13px] lg:leading-5"
              >
                <option value="ORANG_PRIBADI">Orang Pribadi</option>
                <option value="BADAN">Badan (CV / PT)</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="entity-business-type"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
          >
            Bidang Usaha
          </label>
          <input
            id="entity-business-type"
            data-testid="entity-business-type-input"
            type="text"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value)}
            placeholder="Contoh: Kuliner / F&B, Perdagangan, Jasa"
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        <label
          htmlFor="entity-seed-sample"
          className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3 text-[13px] leading-[18px] text-[#1F1F1F]"
        >
          <input
            id="entity-seed-sample"
            data-testid="entity-seed-sample-checkbox"
            type="checkbox"
            checked={seedSampleData}
            onChange={(e) => setSeedSampleData(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#747775] text-[#1A73E8] focus:ring-[#0B57D0]"
          />
          <span>
            <span className="font-medium">
              Isi dengan data contoh sintetis
            </span>
            <span className="block text-[12px] text-[#5F6368]">
              Opsional: memuat nota, faktur, dan mutasi bank fiktif untuk uji
              coba cepat.
            </span>
          </span>
        </label>

        <div className="flex items-start gap-2.5 rounded-xl bg-[#E8F0FE] p-3 text-[#0B57D0]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-[13px] leading-[18px]">
            Anda dapat berpindah entitas kapan saja melalui menu Entitas Aktif
            di bagian atas layar.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {error}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-create-entity"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[44px]"
          >
            {submitting ? "Menyimpan..." : "Simpan Entitas"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}
