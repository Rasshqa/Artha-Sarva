"use client";

import { type FormEvent, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import type {
  AccountCategory,
  AccountingPeriod,
  ChartOfAccount,
  NormalBalance,
} from "@/types/domain";

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DEFAULT_NORMAL_BALANCE: Record<AccountCategory, NormalBalance> = {
  ASET: "DEBIT",
  LIABILITAS: "CREDIT",
  EKUITAS: "CREDIT",
  PENDAPATAN: "CREDIT",
  BEBAN: "DEBIT",
};

function suggestNextPeriod(latestPeriod?: AccountingPeriod): {
  label: string;
  startDate: string;
  endDate: string;
} {
  if (!latestPeriod) {
    return {
      label: "Januari 2027",
      startDate: "2027-01-01",
      endDate: "2027-01-31",
    };
  }
  const [y, m] = latestPeriod.endDate.split("-").map(Number);
  if (!y || !m) {
    return {
      label: "Januari 2027",
      startDate: "2027-01-01",
      endDate: "2027-01-31",
    };
  }
  const nextYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const mm = String(nextMonth).padStart(2, "0");
  return {
    label: `${MONTH_NAMES_ID[nextMonth - 1]} ${nextYear}`,
    startDate: `${nextYear}-${mm}-01`,
    endDate: `${nextYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

interface CreatePeriodSheetProps {
  open: boolean;
  entityId: string;
  latestPeriod?: AccountingPeriod;
  onClose: () => void;
  onCreated: (period: AccountingPeriod) => Promise<void> | void;
}

export function CreatePeriodSheet({
  open,
  entityId,
  latestPeriod,
  onClose,
  onCreated,
}: CreatePeriodSheetProps) {
  const [label, setLabel] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const suggestion = suggestNextPeriod(latestPeriod);
    setLabel(suggestion.label);
    setStartDate(suggestion.startDate);
    setEndDate(suggestion.endDate);
    setErrorMsg(null);
  }, [open, latestPeriod]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${entityId}/periods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, startDate, endDate }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        period?: AccountingPeriod;
        error?: string;
      };
      if (!res.ok || !data.period) {
        throw new Error(data.error || "Gagal membuka Periode Akuntansi baru");
      }
      await onCreated(data.period);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal membuka Periode Akuntansi baru",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Buka Periode Akuntansi Baru"
      description="Tambahkan bulan pelaporan baru setelah Tutup Buku. Rentang tanggal tidak boleh bertumpuk dengan periode lain pada Entitas ini."
      maxWidthClass="max-w-[520px]"
      testId="create-period-sheet"
    >
      <form
        onSubmit={handleSubmit}
        data-testid="create-period-form"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="new-period-label"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
          >
            Label Periode Akuntansi
          </label>
          <input
            id="new-period-label"
            type="text"
            required
            minLength={3}
            maxLength={80}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Contoh: Januari 2027"
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-period-start"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Tanggal Mulai
            </label>
            <input
              id="new-period-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-period-end"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Tanggal Akhir
            </label>
            <input
              id="new-period-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            data-testid="create-period-error"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {errorMsg}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-new-period-button"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[44px]"
          >
            {submitting ? "Menyimpan..." : "Buka Periode"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}

interface CreateAccountSheetProps {
  open: boolean;
  entityId: string;
  onClose: () => void;
  onCreated: (account: ChartOfAccount) => Promise<void> | void;
}

export function CreateAccountSheet({
  open,
  entityId,
  onClose,
  onCreated,
}: CreateAccountSheetProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<AccountCategory>("BEBAN");
  const [normalBalance, setNormalBalance] = useState<NormalBalance>("DEBIT");
  const [isCashOrBank, setIsCashOrBank] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCode("");
    setName("");
    setCategory("BEBAN");
    setNormalBalance("DEBIT");
    setIsCashOrBank(false);
    setErrorMsg(null);
  }, [open]);

  function handleCategoryChange(nextCategory: AccountCategory) {
    setCategory(nextCategory);
    setNormalBalance(DEFAULT_NORMAL_BALANCE[nextCategory]);
    if (nextCategory !== "ASET") {
      setIsCashOrBank(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${entityId}/accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          category,
          normalBalance,
          isCashOrBank,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        account?: ChartOfAccount;
        error?: string;
      };
      if (!res.ok || !data.account) {
        throw new Error(data.error || "Gagal menambahkan akun baru");
      }
      await onCreated(data.account);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menambahkan akun baru",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Tambah Akun Kustom (Daftar Akun)"
      description="Tambahkan akun SAK EMKM khusus Entitas ini dengan kode unik 4 digit. Akun baru langsung tersedia di Draf Jurnal dan Agen Pembukuan."
      maxWidthClass="max-w-[520px]"
      testId="create-account-sheet"
    >
      <form
        onSubmit={handleSubmit}
        data-testid="create-account-form"
        className="flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-account-code"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Kode Akun (4 Digit)
            </label>
            <input
              id="new-account-code"
              type="text"
              inputMode="numeric"
              required
              pattern="[0-9]{4}"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="5285"
              className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] tabular-nums placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="new-account-name"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Nama Akun
            </label>
            <input
              id="new-account-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Beban Kemasan Khusus"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-account-category"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Kategori SAK EMKM
            </label>
            <div className="relative flex items-center">
              <select
                id="new-account-category"
                value={category}
                onChange={(e) =>
                  handleCategoryChange(e.target.value as AccountCategory)
                }
                className="min-h-[48px] w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] pr-9 pl-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
              >
                <option value="ASET">Aset</option>
                <option value="LIABILITAS">Liabilitas</option>
                <option value="EKUITAS">Ekuitas</option>
                <option value="PENDAPATAN">Pendapatan</option>
                <option value="BEBAN">Beban</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-account-normal-balance"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Saldo Normal
            </label>
            <div className="relative flex items-center">
              <select
                id="new-account-normal-balance"
                value={normalBalance}
                onChange={(e) =>
                  setNormalBalance(e.target.value as NormalBalance)
                }
                className="min-h-[48px] w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] pr-9 pl-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
              >
                <option value="DEBIT">Debit</option>
                <option value="CREDIT">Kredit</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <label
          htmlFor="new-account-cash-flag"
          className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2.5 text-[13px] font-medium text-[#1F1F1F]"
        >
          <input
            id="new-account-cash-flag"
            type="checkbox"
            checked={isCashOrBank}
            onChange={(e) => setIsCashOrBank(e.target.checked)}
            className="h-4 w-4 rounded border-[#747775] text-[#1A73E8] focus:ring-[#0B57D0]"
          />
          <span>Tandai sebagai akun Kas atau Bank (termasuk Rekonsiliasi Bank)</span>
        </label>

        {errorMsg && (
          <p
            role="alert"
            data-testid="create-account-error"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {errorMsg}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-new-account-button"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[44px]"
          >
            {submitting ? "Menyimpan..." : "Simpan Akun"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}
