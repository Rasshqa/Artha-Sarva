"use client";

import { AlertTriangle, CheckCircle2, FileBarChart2, Scale } from "lucide-react";
import { AnimatedRupiah, ShimmerSkeleton } from "@/components/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateId, formatIdr } from "@/lib/format";
import type { FinancialStatementLine, FinancialStatements } from "@/types/domain";

function StatementLineList({
  lines,
  emptyLabel,
}: {
  lines: FinancialStatementLine[];
  emptyLabel: string;
}) {
  if (lines.length === 0) {
    return <p className="text-[13px] text-[#5F6368]">{emptyLabel}</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {lines.map((line) => (
        <li
          key={line.accountId}
          className="flex items-start justify-between gap-3 text-[13px] leading-5"
        >
          <span className="min-w-0 text-[#1F1F1F]">
            <span className="font-metric mr-2 text-[12px] text-[#5F6368] tabular-nums">
              {line.accountCode}
            </span>
            <span className="break-words">{line.accountName}</span>
          </span>
          <span className="font-metric shrink-0 font-medium text-[#1F1F1F] tabular-nums whitespace-nowrap">
            {formatIdr(line.balance)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function FinancialStatementsSection({
  statements,
  loading,
  onInspectBalanced,
}: {
  statements: FinancialStatements | null;
  loading: boolean;
  onInspectBalanced?: () => void;
}) {
  return (
    <section aria-labelledby="sak-emkm-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="sak-emkm-title"
          className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
        >
          Laporan Keuangan SAK EMKM
        </h2>
        {statements && (
          <span className="font-metric rounded-full bg-[#F1F3F4] px-3 py-1 text-[12px] font-medium text-[#444746] tabular-nums">
            {statements.postedJournalCount} Jurnal Terposting
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {/* 1. Laporan Laba Rugi */}
        <article
          data-testid="income-statement-section"
          className="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
        >
          <div>
            <div className="border-b border-[#DADCE0] px-5 py-4 lg:px-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                  <FileBarChart2
                    className="h-4 w-4 shrink-0 text-[#0B57D0]"
                    aria-hidden="true"
                  />
                  <span>Laporan Laba Rugi</span>
                </h3>
                <span className="text-[12px] font-medium text-[#5F6368]">
                  {statements?.period.label ?? "-"}
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-4 text-[#5F6368]">
                Dihitung secara deterministik dari Buku Besar periode berjalan.
              </p>
            </div>

            {loading || !statements ? (
              <div className="flex flex-col gap-3 p-6" role="status" aria-label="Menghitung Laporan Laba Rugi...">
                <ShimmerSkeleton className="h-4 w-28" />
                <ShimmerSkeleton className="h-5 w-full" />
                <ShimmerSkeleton className="h-5 w-4/5" />
                <ShimmerSkeleton className="mt-2 h-4 w-24" />
                <ShimmerSkeleton className="h-5 w-full" />
              </div>
            ) : (
              <div className="divide-y divide-[#DADCE0]">
                {/* Pendapatan */}
                <div className="px-5 py-4 lg:px-6">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                    Pendapatan
                  </p>
                  <StatementLineList
                    lines={statements.incomeStatement.revenues}
                    emptyLabel="Belum ada Pendapatan terposting pada periode ini."
                  />
                  <div className="mt-3 flex items-center justify-between border-t border-[#DADCE0]/70 pt-2.5 text-[13px] font-semibold text-[#1F1F1F]">
                    <span>Total Pendapatan</span>
                    <span className="font-metric tabular-nums whitespace-nowrap">
                      <AnimatedRupiah
                        value={statements.incomeStatement.totalRevenue}
                        testId="total-revenue-value"
                      />
                    </span>
                  </div>
                </div>

                {/* Beban */}
                <div className="px-5 py-4 lg:px-6">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                    Beban
                  </p>
                  <StatementLineList
                    lines={statements.incomeStatement.expenses}
                    emptyLabel="Belum ada Beban terposting pada periode ini."
                  />
                  <div className="mt-3 flex items-center justify-between border-t border-[#DADCE0]/70 pt-2.5 text-[13px] font-semibold text-[#1F1F1F]">
                    <span>Total Beban</span>
                    <span className="font-metric tabular-nums whitespace-nowrap">
                      <AnimatedRupiah
                        value={statements.incomeStatement.totalExpenses}
                        testId="total-expenses-value"
                      />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {statements && !loading && (
            <div className="flex items-center justify-between gap-3 border-t border-[#DADCE0] bg-[#F8F9FA] px-5 py-4 lg:px-6">
              <span className="text-[14px] font-semibold text-[#1F1F1F]">
                Laba (Rugi) Bersih Periode Berjalan
              </span>
              <span
                className={`font-metric text-[18px] font-semibold leading-6 tabular-nums whitespace-nowrap ${
                  statements.incomeStatement.netIncome < 0
                    ? "text-[#B3261E]"
                    : "text-[#137333]"
                }`}
              >
                <AnimatedRupiah
                  value={statements.incomeStatement.netIncome}
                  testId="net-income-value"
                />
              </span>
            </div>
          )}
        </article>

        {/* 2. Laporan Posisi Keuangan (Neraca) */}
        <article
          data-testid="balance-sheet-section"
          className="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
        >
          <div>
            <div className="border-b border-[#DADCE0] px-5 py-4 lg:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                  <Scale
                    className="h-4 w-4 shrink-0 text-[#0B57D0]"
                    aria-hidden="true"
                  />
                  <span>Laporan Posisi Keuangan (Neraca)</span>
                </h3>
                {statements &&
                  (statements.balanceSheet.isBalanced && onInspectBalanced ? (
                    <button
                      type="button"
                      onClick={onInspectBalanced}
                      aria-label="Tampilkan analisis Neraca Seimbang bersama Arva"
                      className="rounded-full focus-visible:outline-2 focus-visible:outline-[#0B57D0]"
                    >
                      <StatusBadge
                        testId="neraca-balance-badge"
                        variant="success"
                        icon={
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        }
                      >
                        Neraca Seimbang
                      </StatusBadge>
                    </button>
                  ) : (
                    <StatusBadge
                      testId="neraca-balance-badge"
                      variant={
                        statements.balanceSheet.isBalanced ? "success" : "error"
                      }
                      icon={
                        statements.balanceSheet.isBalanced ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )
                      }
                    >
                      {statements.balanceSheet.isBalanced
                        ? "Neraca Seimbang"
                        : `Selisih ${formatIdr(statements.balanceSheet.difference)}`}
                    </StatusBadge>
                  ))}
              </div>
              <p className="mt-1 text-[12px] leading-4 text-[#5F6368]">
                Posisi kumulatif per{" "}
                <strong className="font-semibold text-[#444746]">
                  {statements ? formatDateId(statements.period.endDate) : "-"}
                </strong>{" "}
                (SAK EMKM Bab 4: Aset = Liabilitas + Ekuitas).
              </p>
            </div>

            {loading || !statements ? (
              <div className="flex flex-col gap-3 p-6" role="status" aria-label="Menghitung Laporan Posisi Keuangan (Neraca)...">
                <ShimmerSkeleton className="h-4 w-24" />
                <ShimmerSkeleton className="h-5 w-full" />
                <ShimmerSkeleton className="h-5 w-4/5" />
                <ShimmerSkeleton className="mt-2 h-4 w-28" />
                <ShimmerSkeleton className="h-5 w-full" />
              </div>
            ) : (
              <div className="divide-y divide-[#DADCE0]">
                {/* Aset */}
                <div className="px-5 py-4 lg:px-6">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                    Aset
                  </p>
                  <StatementLineList
                    lines={statements.balanceSheet.assets}
                    emptyLabel="Tidak ada saldo Aset."
                  />
                  <div className="mt-3 flex items-center justify-between border-t border-[#DADCE0]/70 pt-2.5 text-[13px] font-semibold text-[#1F1F1F]">
                    <span>Total Aset</span>
                    <span className="font-metric tabular-nums whitespace-nowrap">
                      <AnimatedRupiah
                        value={statements.balanceSheet.totalAssets}
                        testId="total-assets-value"
                      />
                    </span>
                  </div>
                </div>

                {/* Liabilitas */}
                <div className="px-5 py-4 lg:px-6">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                    Liabilitas
                  </p>
                  <StatementLineList
                    lines={statements.balanceSheet.liabilities}
                    emptyLabel="Tidak ada saldo Liabilitas."
                  />
                  <div className="mt-3 flex items-center justify-between border-t border-[#DADCE0]/70 pt-2.5 text-[13px] font-semibold text-[#1F1F1F]">
                    <span>Total Liabilitas</span>
                    <span className="font-metric tabular-nums whitespace-nowrap">
                      <AnimatedRupiah
                        value={statements.balanceSheet.totalLiabilities}
                        testId="total-liabilities-value"
                      />
                    </span>
                  </div>
                </div>

                {/* Ekuitas */}
                <div className="px-5 py-4 lg:px-6">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                    Ekuitas
                  </p>
                  <div className="flex flex-col gap-2">
                    <StatementLineList
                      lines={statements.balanceSheet.equity}
                      emptyLabel="Belum ada akun Ekuitas."
                    />
                    <div className="flex items-start justify-between gap-3 text-[13px] leading-5">
                      <span className="italic text-[#444746]">
                        Laba (Rugi) Periode Berjalan
                      </span>
                      <span className="font-metric shrink-0 font-medium text-[#1F1F1F] tabular-nums whitespace-nowrap">
                        {formatIdr(
                          statements.balanceSheet.currentPeriodEarnings,
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#DADCE0]/70 pt-2.5 text-[13px] font-semibold text-[#1F1F1F]">
                    <span>Total Ekuitas</span>
                    <span className="font-metric tabular-nums whitespace-nowrap">
                      <AnimatedRupiah
                        value={statements.balanceSheet.totalEquity}
                        testId="total-equity-value"
                      />
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {statements && !loading && (
            <div className="flex items-center justify-between gap-3 border-t border-[#DADCE0] bg-[#F8F9FA] px-5 py-4 lg:px-6">
              <span className="text-[14px] font-semibold text-[#1F1F1F]">
                Total Liabilitas + Ekuitas
              </span>
              <span className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums whitespace-nowrap">
                <AnimatedRupiah
                  value={statements.balanceSheet.totalLiabilitiesAndEquity}
                  testId="total-liabilities-equity-value"
                />
              </span>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
