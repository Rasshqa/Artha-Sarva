"use client";

import { BookOpen, Plus } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AccountCategory, ChartOfAccount } from "@/types/domain";

const CATEGORY_TABS: Array<{ key: "ALL" | AccountCategory; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "ASET", label: "Aset" },
  { key: "LIABILITAS", label: "Liabilitas" },
  { key: "EKUITAS", label: "Ekuitas" },
  { key: "PENDAPATAN", label: "Pendapatan" },
  { key: "BEBAN", label: "Beban" },
];

const CATEGORY_LABELS: Record<AccountCategory, string> = {
  ASET: "Aset",
  LIABILITAS: "Liabilitas",
  EKUITAS: "Ekuitas",
  PENDAPATAN: "Pendapatan",
  BEBAN: "Beban",
};

interface ChartOfAccountsSectionProps {
  accounts: ChartOfAccount[];
  selectedCategory: "ALL" | AccountCategory;
  onSelectCategory: (category: "ALL" | AccountCategory) => void;
  onOpenCreateAccount?: () => void;
  className?: string;
}

export function ChartOfAccountsSection({
  accounts,
  selectedCategory,
  onSelectCategory,
  onOpenCreateAccount,
  className = "",
}: ChartOfAccountsSectionProps) {
  const filteredAccounts =
    selectedCategory === "ALL"
      ? accounts
      : accounts.filter((acc) => acc.category === selectedCategory);

  return (
    <section
      data-testid="coa-table"
      aria-labelledby="daftar-akun-heading"
      className={`flex min-w-0 flex-col gap-3 ${className}`.trim()}
    >
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen
              className="h-4 w-4 shrink-0 text-[#0B57D0]"
              aria-hidden="true"
            />
            <h2
              id="daftar-akun-heading"
              className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              Daftar Akun SAK EMKM ({filteredAccounts.length})
            </h2>
          </div>

          {onOpenCreateAccount && (
            <button
              type="button"
              data-testid="new-account-button"
              onClick={onOpenCreateAccount}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[38px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Akun</span>
            </button>
          )}
        </div>

        <fieldset
          aria-label="Filter kategori akun"
          className="m-0 flex w-full min-w-0 flex-wrap items-center gap-1.5 border-0 p-0 [min-inline-size:0] lg:w-auto"
        >
          {CATEGORY_TABS.map((tab) => {
            const isSelected = selectedCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCategory(tab.key)}
                className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full px-3.5 text-[12px] font-medium leading-4 transition-colors duration-150 ease-out lg:min-h-[34px] ${
                  isSelected
                    ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
                    : "border border-[#DADCE0] bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </fieldset>
      </div>

      {/* Desktop Google Sheets Table */}
      <div className="hidden overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF] lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="h-12 border-b border-[#DADCE0] bg-[#F1F3F4]">
                <th
                  scope="col"
                  className="whitespace-nowrap py-2.5 pr-4 pl-6 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                >
                  Kode Akun
                </th>
                <th
                  scope="col"
                  className="px-4 py-2.5 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                >
                  Nama Akun
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-2.5 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                >
                  Kategori
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-4 py-2.5 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                >
                  Saldo Normal
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap py-2.5 pr-6 pl-4 text-right text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                >
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DADCE0]">
              {filteredAccounts.map((acc) => (
                <tr
                  key={acc.id}
                  className="h-12 transition-colors duration-150 ease-out hover:bg-[#F8F9FA]/75"
                >
                  <td className="font-metric whitespace-nowrap py-2.5 pr-4 pl-6 text-[14px] font-medium text-[#1F1F1F] tabular-nums">
                    {acc.code}
                  </td>
                  <td className="px-4 py-2.5 text-[14px] text-[#1F1F1F]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{acc.name}</span>
                      {acc.isCashOrBank && (
                        <StatusBadge variant="info">Kas/Bank</StatusBadge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[13px] text-[#444746]">
                    {CATEGORY_LABELS[acc.category]}
                  </td>
                  <td className="px-4 py-2.5 text-[13px] text-[#444746]">
                    {acc.normalBalance === "DEBIT" ? "Debit" : "Kredit"}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-6 pl-4 text-right">
                    <StatusBadge variant={acc.isActive ? "success" : "neutral"}>
                      {acc.isActive ? "Aktif" : "Nonaktif"}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Stacked CoA Cards (< 1024px) */}
      <div className="flex flex-col gap-2.5 lg:hidden">
        {filteredAccounts.map((acc) => (
          <article
            key={acc.id}
            className="flex items-start justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-metric text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                  {acc.code}
                </span>
                {acc.isCashOrBank && (
                  <StatusBadge variant="info">Kas/Bank</StatusBadge>
                )}
              </div>
              <h3 className="text-[14px] font-medium leading-5 text-[#1F1F1F]">
                {acc.name}
              </h3>
              <p className="text-[12px] text-[#5F6368]">
                {CATEGORY_LABELS[acc.category]} &bull; Saldo Normal:{" "}
                {acc.normalBalance === "DEBIT" ? "Debit" : "Kredit"}
              </p>
            </div>
            <StatusBadge
              variant={acc.isActive ? "success" : "neutral"}
              className="shrink-0"
            >
              {acc.isActive ? "Aktif" : "Nonaktif"}
            </StatusBadge>
          </article>
        ))}
      </div>
    </section>
  );
}
