"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileBarChart2,
  FileSpreadsheet,
  FileText,
  History,
  Scale,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import { formatDateId, formatDateTimeId, formatIdr } from "@/lib/format";
import type {
  AuditLog,
  FinancialStatements,
  TaxRegulationCitation,
  TaxSummary,
} from "@/types/domain";

const CATEGORY_LABELS: Record<TaxRegulationCitation["category"], string> = {
  PP_55_2022: "PP 55/2022",
  UU_HPP: "UU HPP",
  PMK_PPN: "PMK PPN",
  SAK_EMKM: "SAK EMKM",
};

export default function LaporanPajakPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [statements, setStatements] = useState<FinancialStatements | null>(
    null,
  );
  const [taxSummary, setTaxSummary] = useState<TaxSummary | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittingFinalize, setSubmittingFinalize] = useState(false);

  // Regulation knowledge base search
  const [regQuery, setRegQuery] = useState("");
  const [regResults, setRegResults] = useState<TaxRegulationCitation[]>([]);
  const [searchingReg, setSearchingReg] = useState(false);

  // Keep selectedPeriodId synced with active entity's periods
  useEffect(() => {
    const periods = context?.periods ?? [];
    if (periods.length === 0) {
      setSelectedPeriodId("");
      return;
    }
    if (!periods.some((p) => p.id === selectedPeriodId)) {
      setSelectedPeriodId(periods[0].id);
    }
  }, [context?.periods, selectedPeriodId]);

  const fetchAll = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    const periodParam = selectedPeriodId
      ? `?periodId=${encodeURIComponent(selectedPeriodId)}`
      : "";
    try {
      const [stmtRes, taxRes, logsRes] = await Promise.all([
        fetch(
          `/api/entities/${activeEntityId}/reports/financial-statements${periodParam}`,
          { cache: "no-store" },
        ),
        fetch(
          `/api/entities/${activeEntityId}/tax-summary${periodParam}`,
          { cache: "no-store" },
        ),
        fetch(`/api/entities/${activeEntityId}/audit-logs?limit=100`, {
          cache: "no-store",
        }),
      ]);

      const [stmtData, taxData, logsData] = await Promise.all([
        stmtRes.json(),
        taxRes.json(),
        logsRes.json(),
      ]);

      if (!stmtRes.ok) {
        throw new Error(stmtData.error || "Gagal memuat Laporan Keuangan");
      }
      if (!taxRes.ok) {
        throw new Error(taxData.error || "Gagal memuat Ringkasan Pajak");
      }

      setStatements(stmtData.statements as FinancialStatements);
      setTaxSummary(taxData.taxSummary as TaxSummary);
      if (logsRes.ok) {
        setLogs((logsData.logs as AuditLog[]) ?? []);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat laporan & pajak",
      );
    } finally {
      setLoading(false);
    }
  }, [activeEntityId, selectedPeriodId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleSearchRegulations = useCallback(async (q: string) => {
    setSearchingReg(true);
    try {
      const res = await fetch(
        `/api/tax-regulations?q=${encodeURIComponent(q)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const data = await res.json();
        setRegResults((data.regulations as TaxRegulationCitation[]) ?? []);
      }
    } finally {
      setSearchingReg(false);
    }
  }, []);

  useEffect(() => {
    void handleSearchRegulations(regQuery);
  }, [regQuery, handleSearchRegulations]);

  const handleRequestFinalizeTax = async () => {
    if (!activeEntityId || !taxSummary) return;
    setSubmittingFinalize(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/tax-summary/finalize-request`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            periodId: taxSummary.periodId,
            requestedBy: "Akuntan",
            rationale: `Pengajuan finalisasi Ringkasan Pajak periode ${taxSummary.periodLabel}`,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Gagal mengajukan finalisasi Ringkasan Pajak",
        );
      }
      await Promise.all([fetchAll(), refreshContext()]);
      showNotice(
        "Pengajuan finalisasi Ringkasan Pajak dikirim ke Gerbang Persetujuan untuk disetujui akuntan.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengajukan finalisasi Ringkasan Pajak",
      );
    } finally {
      setSubmittingFinalize(false);
    }
  };

  const entity = context?.entity;
  const isPkp = entity?.taxStatus === "PKP";
  const periodQuery = selectedPeriodId
    ? `&periodId=${encodeURIComponent(selectedPeriodId)}`
    : "";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Period selector */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Pelaporan SAK EMKM &amp; Kepatuhan Pajak
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Laporan &amp; Pajak + Jejak Audit
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Entitas aktif:{" "}
            <strong className="text-slate-900">{entity?.name}</strong> &bull;{" "}
            <span>
              {isPkp ? "PKP (PPN 11%)" : "Non-PKP (PPh Final UMKM 0,5%)"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="period-selector"
            className="text-xs font-medium text-slate-600"
          >
            Periode Akuntansi:
          </label>
          <select
            id="period-selector"
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {(context?.periods ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.status === "TUTUP_BUKU" ? "Tutup Buku" : "Terbuka"}
                )
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Export Toolbar */}
      {activeEntityId && (
        <section
          aria-label="Ekspor Laporan PDF dan CSV"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Download className="h-4 w-4 text-emerald-700" />
            Ekspor Siap Cetak (PDF) &amp; Data Mentah (CSV)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/entities/${activeEntityId}/exports/pdf?type=financial-statements${periodQuery}`}
              data-testid="export-pdf-financial"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF Laporan Keuangan
            </a>
            <a
              href={`/api/entities/${activeEntityId}/exports/pdf?type=tax-summary${periodQuery}`}
              data-testid="export-pdf-tax"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF Ringkasan Pajak
            </a>
            <a
              href={`/api/entities/${activeEntityId}/exports/csv?type=buku-besar${periodQuery}`}
              data-testid="export-csv-ledger"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              CSV Buku Besar
            </a>
            <a
              href={`/api/entities/${activeEntityId}/exports/csv?type=laba-rugi${periodQuery}`}
              data-testid="export-csv-income"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              CSV Laba Rugi
            </a>
            <a
              href={`/api/entities/${activeEntityId}/exports/csv?type=neraca${periodQuery}`}
              data-testid="export-csv-balance"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              CSV Neraca
            </a>
            <a
              href={`/api/entities/${activeEntityId}/exports/csv?type=ringkasan-pajak${periodQuery}`}
              data-testid="export-csv-tax"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              CSV Ringkasan Pajak
            </a>
          </div>
        </section>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Deterministic SAK EMKM Financial Statements */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Laporan Laba Rugi */}
        <section
          data-testid="income-statement-section"
          className="rounded-xl border border-slate-200 bg-white overflow-hidden"
        >
          <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <FileBarChart2 className="h-4 w-4 text-emerald-700" />
                Laporan Laba Rugi (SAK EMKM)
              </h2>
              {statements && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {statements.postedJournalCount} Jurnal Terposting
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Dihitung secara deterministik dari Buku Besar untuk periode{" "}
              <strong>{statements?.period.label ?? "-"}</strong>.
            </p>
          </div>

          {loading || !statements ? (
            <div className="p-6 text-sm text-slate-500">
              Menghitung Laporan Laba Rugi...
            </div>
          ) : (
            <div className="divide-y divide-slate-100 px-6 py-4 text-xs">
              <div className="pb-3">
                <p className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Pendapatan
                </p>
                {statements.incomeStatement.revenues.length === 0 ? (
                  <p className="text-slate-500">
                    Belum ada Pendapatan terposting pada periode ini.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {statements.incomeStatement.revenues.map((line) => (
                      <li
                        key={line.accountId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-800">
                          <span className="mr-2 font-mono text-slate-500">
                            {line.accountCode}
                          </span>
                          {line.accountName}
                        </span>
                        <span className="tabular-nums font-medium text-slate-900">
                          {formatIdr(line.balance)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                  <span>Total Pendapatan</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-revenue-value"
                  >
                    {formatIdr(statements.incomeStatement.totalRevenue)}
                  </span>
                </div>
              </div>

              <div className="py-3">
                <p className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Beban
                </p>
                {statements.incomeStatement.expenses.length === 0 ? (
                  <p className="text-slate-500">
                    Belum ada Beban terposting pada periode ini.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {statements.incomeStatement.expenses.map((line) => (
                      <li
                        key={line.accountId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-800">
                          <span className="mr-2 font-mono text-slate-500">
                            {line.accountCode}
                          </span>
                          {line.accountName}
                        </span>
                        <span className="tabular-nums font-medium text-slate-900">
                          {formatIdr(line.balance)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                  <span>Total Beban</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-expenses-value"
                  >
                    {formatIdr(statements.incomeStatement.totalExpenses)}
                  </span>
                </div>
              </div>

              <div className="pt-3">
                <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-950">
                  <span>Laba (Rugi) Bersih</span>
                  <span className="tabular-nums" data-testid="net-income-value">
                    {formatIdr(statements.incomeStatement.netIncome)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2. Laporan Posisi Keuangan (Neraca) */}
        <section
          data-testid="balance-sheet-section"
          className="rounded-xl border border-slate-200 bg-white overflow-hidden"
        >
          <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Scale className="h-4 w-4 text-emerald-700" />
                Laporan Posisi Keuangan (Neraca)
              </h2>
              {statements && (
                <span
                  data-testid="neraca-balance-badge"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    statements.balanceSheet.isBalanced
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-rose-100 text-rose-900"
                  }`}
                >
                  {statements.balanceSheet.isBalanced ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Seimbang (Aset = Liabilitas + Ekuitas)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Selisih {formatIdr(statements.balanceSheet.difference)}
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Posisi kumulatif per{" "}
              <strong>
                {statements ? formatDateId(statements.period.endDate) : "-"}
              </strong>{" "}
              (SAK EMKM Bab 4).
            </p>
          </div>

          {loading || !statements ? (
            <div className="p-6 text-sm text-slate-500">
              Menghitung Laporan Posisi Keuangan (Neraca)...
            </div>
          ) : (
            <div className="divide-y divide-slate-100 px-6 py-4 text-xs">
              {/* Aset */}
              <div className="pb-3">
                <p className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Aset
                </p>
                <ul className="space-y-1.5">
                  {statements.balanceSheet.assets.map((line) => (
                    <li
                      key={line.accountId}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800">
                        <span className="mr-2 font-mono text-slate-500">
                          {line.accountCode}
                        </span>
                        {line.accountName}
                      </span>
                      <span className="tabular-nums font-medium text-slate-900">
                        {formatIdr(line.balance)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                  <span>Total Aset</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-assets-value"
                  >
                    {formatIdr(statements.balanceSheet.totalAssets)}
                  </span>
                </div>
              </div>

              {/* Liabilitas */}
              <div className="py-3">
                <p className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Liabilitas
                </p>
                {statements.balanceSheet.liabilities.length === 0 ? (
                  <p className="text-slate-500">Tidak ada saldo Liabilitas.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {statements.balanceSheet.liabilities.map((line) => (
                      <li
                        key={line.accountId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-800">
                          <span className="mr-2 font-mono text-slate-500">
                            {line.accountCode}
                          </span>
                          {line.accountName}
                        </span>
                        <span className="tabular-nums font-medium text-slate-900">
                          {formatIdr(line.balance)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                  <span>Total Liabilitas</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-liabilities-value"
                  >
                    {formatIdr(statements.balanceSheet.totalLiabilities)}
                  </span>
                </div>
              </div>

              {/* Ekuitas */}
              <div className="py-3">
                <p className="mb-2 font-semibold uppercase tracking-wider text-slate-500">
                  Ekuitas
                </p>
                <ul className="space-y-1.5">
                  {statements.balanceSheet.equity.map((line) => (
                    <li
                      key={line.accountId}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800">
                        <span className="mr-2 font-mono text-slate-500">
                          {line.accountCode}
                        </span>
                        {line.accountName}
                      </span>
                      <span className="tabular-nums font-medium text-slate-900">
                        {formatIdr(line.balance)}
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-2">
                    <span className="italic text-slate-700">
                      Laba (Rugi) Periode Berjalan
                    </span>
                    <span className="tabular-nums font-medium text-slate-900">
                      {formatIdr(statements.balanceSheet.currentPeriodEarnings)}
                    </span>
                  </li>
                </ul>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 font-semibold text-slate-900">
                  <span>Total Ekuitas</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-equity-value"
                  >
                    {formatIdr(statements.balanceSheet.totalEquity)}
                  </span>
                </div>
              </div>

              <div className="pt-3">
                <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3.5 py-2.5 text-sm font-bold text-white">
                  <span>Total Liabilitas &amp; Ekuitas</span>
                  <span
                    className="tabular-nums"
                    data-testid="total-liabilities-equity-value"
                  >
                    {formatIdr(
                      statements.balanceSheet.totalLiabilitiesAndEquity,
                    )}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Ringkasan Pajak + Clickable Regulation Citations */}
      <section
        data-testid="tax-summary-section"
        className="rounded-xl border border-slate-200 bg-white overflow-hidden"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Ringkasan Pajak ({isPkp ? "PKP — PPN 11%" : "Non-PKP — PPh Final UMKM 0,5%"})
              </h2>
              {taxSummary && (
                <span
                  data-testid="tax-summary-status"
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    taxSummary.status === "FINALIZED"
                      ? "bg-emerald-100 text-emerald-900"
                      : taxSummary.status === "PENDING_APPROVAL"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {taxSummary.status === "FINALIZED"
                    ? "Difinalisasi"
                    : taxSummary.status === "PENDING_APPROVAL"
                      ? "Menunggu Persetujuan"
                      : "Draf (Belum Difinalisasi)"}
                </span>
              )}
            </div>
            <p
              className="mt-1 text-xs text-slate-600"
              data-testid="tax-regime-summary"
            >
              {isPkp
                ? "Rezim PKP: Ringkasan PPN Masukan (1140) vs. PPN Keluaran (2120) berdasarkan UU HPP dan PMK PPN."
                : "Rezim Non-PKP: Perhitungan PPh Final UMKM 0,5% berdasarkan PP 55/2022 dengan pemantauan batas Rp500 juta/tahun WP Orang Pribadi."}
            </p>
          </div>

          {taxSummary && (
            <div className="flex items-center gap-2">
              {taxSummary.status === "PENDING_APPROVAL" ? (
                <Link
                  href="/gerbang-persetujuan"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Tinjau di Gerbang Persetujuan &rarr;
                </Link>
              ) : taxSummary.status === "FINALIZED" ? (
                <span className="text-xs font-medium text-emerald-800">
                  Disetujui oleh <strong>{taxSummary.finalizedBy}</strong> pada{" "}
                  {taxSummary.finalizedAt
                    ? formatDateTimeId(taxSummary.finalizedAt)
                    : "-"}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={submittingFinalize}
                  onClick={() => void handleRequestFinalizeTax()}
                  data-testid="request-finalize-tax-button"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submittingFinalize
                    ? "Mengirim..."
                    : "Ajukan Finalisasi Pajak"}
                </button>
              )}
            </div>
          )}
        </div>

        {loading || !taxSummary ? (
          <div className="p-6 text-sm text-slate-500">
            Menghitung Ringkasan Pajak...
          </div>
        ) : (
          <div className="space-y-5 p-6">
            {/* Key Tax Metrics */}
            {taxSummary.taxRegime === "PPH_FINAL_UMKM" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Omzet Periode Ini
                  </p>
                  <p className="mt-1 tabular-nums text-base font-bold text-slate-900">
                    {formatIdr(taxSummary.periodGrossTurnover)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Omzet Kumulatif Tahunan
                  </p>
                  <p className="mt-1 tabular-nums text-base font-bold text-slate-900">
                    {formatIdr(taxSummary.cumulativeAnnualTurnover)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    DPP Kena Pajak (Bebas: {formatIdr(taxSummary.exemptTurnover)})
                  </p>
                  <p className="mt-1 tabular-nums text-base font-bold text-slate-900">
                    {formatIdr(taxSummary.taxableBase)}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                    PPh Final 0,5% Terutang
                  </p>
                  <p
                    className="mt-1 tabular-nums text-base font-bold text-emerald-950"
                    data-testid="tax-net-payable-value"
                  >
                    {formatIdr(taxSummary.netTaxPayable)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    DPP Penjualan Periode
                  </p>
                  <p className="mt-1 tabular-nums text-base font-bold text-slate-900">
                    {formatIdr(taxSummary.periodGrossTurnover)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    PPN Keluaran (2120)
                  </p>
                  <p
                    className="mt-1 tabular-nums text-base font-bold text-slate-900"
                    data-testid="ppn-keluaran-value"
                  >
                    {formatIdr(taxSummary.ppnKeluaran)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    PPN Masukan (1140)
                  </p>
                  <p
                    className="mt-1 tabular-nums text-base font-bold text-slate-900"
                    data-testid="ppn-masukan-value"
                  >
                    {formatIdr(taxSummary.ppnMasukan)}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                    {taxSummary.ppnPosition === "KURANG_BAYAR"
                      ? "PPN Kurang Bayar"
                      : taxSummary.ppnPosition === "LEBIH_BAYAR"
                        ? "PPN Lebih Bayar"
                        : "PPN Nihil"}
                  </p>
                  <p
                    className="mt-1 tabular-nums text-base font-bold text-emerald-950"
                    data-testid="tax-net-payable-value"
                  >
                    {formatIdr(Math.abs(taxSummary.netTaxPayable))}
                  </p>
                </div>
              </div>
            )}

            {/* Calculation Explanation */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700">
              <strong className="text-slate-900">Catatan Perhitungan: </strong>
              {taxSummary.calculationNotes}
            </div>

            {/* Verifiable Clickable Citations */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                Dasar Hukum &amp; Referensi Regulasi Terverifikasi (
                {taxSummary.citations.length})
              </h3>
              <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                {taxSummary.citations.map((cite) => (
                  <a
                    key={cite.id}
                    href={cite.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="tax-citation-link"
                    className="group block rounded-lg border border-slate-200 bg-white p-3.5 transition hover:border-emerald-400 hover:bg-emerald-50/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                        {CATEGORY_LABELS[cite.category]}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-700" />
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900 group-hover:text-emerald-800">
                      {cite.code} &mdash; {cite.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {cite.summary}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-slate-500">
                      {cite.articleRef}
                    </p>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Indonesian Tax & Accounting Knowledge Base Search */}
      <section
        data-testid="regulation-search-section"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Search className="h-4 w-4 text-emerald-700" />
              Basis Pengetahuan Regulasi Pajak &amp; SAK EMKM
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Cari rujukan pasal PP 55/2022, UU HPP, PMK PPN, dan SAK EMKM
              secara langsung.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={regQuery}
              onChange={(e) => setRegQuery(e.target.value)}
              placeholder="Cari: 500 juta, PPN 11%, SAK EMKM..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {searchingReg ? (
            <p className="text-xs text-slate-500">Mencari regulasi...</p>
          ) : regResults.length === 0 ? (
            <p className="text-xs text-slate-500">
              Tidak ada regulasi yang cocok dengan kata kunci &ldquo;{regQuery}
              &rdquo;.
            </p>
          ) : (
            regResults.map((reg) => (
              <a
                key={reg.id}
                href={reg.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs hover:border-emerald-400 hover:bg-slate-50"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {reg.code} &bull; {reg.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {reg.articleRef}
                  </p>
                </div>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              </a>
            ))
          )}
        </div>
      </section>

      {/* Immutable Jejak Audit (kept intact from Ticket #3) */}
      <section
        data-testid="audit-log-section"
        className="rounded-xl border border-slate-200 bg-white overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <History className="h-4 w-4 text-emerald-700" />
              Jejak Audit ({logs.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Log kronologis permanen (append-only) untuk setiap pengajuan dan
              keputusan Gerbang Persetujuan pada{" "}
              <strong>{entity?.name}</strong>.
            </p>
          </div>
        </div>

        {loading && logs.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            Memuat Jejak Audit...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-6 text-sm text-slate-600">
            Belum ada catatan Jejak Audit untuk Entitas ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Waktu</th>
                  <th className="px-5 py-3">Aktor</th>
                  <th className="px-5 py-3">Aksi</th>
                  <th className="px-5 py-3">Alasan / Rasional</th>
                  <th className="px-5 py-3">Sebelum / Sesudah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    data-testid="audit-log-row"
                    className="align-top hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDateTimeId(log.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-900">
                      {log.actor}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-700">
                      {log.rationale || "-"}
                    </td>
                    <td className="px-5 py-3">
                      <details className="cursor-pointer">
                        <summary className="font-medium text-emerald-700 hover:underline">
                          Lihat State
                        </summary>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <pre className="max-h-40 overflow-auto rounded bg-slate-900 p-2 text-[10px] text-slate-200">
                            {`BEFORE:\n${JSON.stringify(log.beforeState, null, 2)}`}
                          </pre>
                          <pre className="max-h-40 overflow-auto rounded bg-slate-900 p-2 text-[10px] text-emerald-200">
                            {`AFTER:\n${JSON.stringify(log.afterState, null, 2)}`}
                          </pre>
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
