"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { ChevronDown, Download } from "lucide-react";
import { useArvaOptional } from "@/components/arva";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { useEntityWorkspace } from "@/components/entity-context";
import { SPRING_SNAPPY } from "@/components/motion";
import { AuditLogSection } from "@/components/reports/audit-log-section";
import {
  ExportCsvBar,
  ExportPdfActions,
  MobileExportSheet,
} from "@/components/reports/export-sheet";
import { FinancialStatementsSection } from "@/components/reports/financial-statements-section";
import { RegulationSearchSection } from "@/components/reports/regulation-search-section";
import { TaxSummarySection } from "@/components/reports/tax-summary-section";
import type {
  AuditLog,
  FinancialStatements,
  TaxSummary,
} from "@/types/domain";

type MobileReportTab = "keuangan" | "pajak" | "regulasi" | "audit";

const MOBILE_TABS: { id: MobileReportTab; label: string }[] = [
  { id: "keuangan", label: "Keuangan" },
  { id: "pajak", label: "Pajak" },
  { id: "regulasi", label: "Regulasi" },
  { id: "audit", label: "Jejak Audit" },
];

export default function LaporanPajakPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const arva = useArvaOptional();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [statements, setStatements] = useState<FinancialStatements | null>(
    null,
  );
  const [taxSummary, setTaxSummary] = useState<TaxSummary | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittingFinalize, setSubmittingFinalize] = useState(false);
  const [activeMobileTab, setActiveMobileTab] =
    useState<MobileReportTab>("keuangan");
  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  const periods = context?.periods ?? [];
  const effectivePeriodId = periods.some((p) => p.id === selectedPeriodId)
    ? selectedPeriodId
    : (periods[0]?.id ?? "");

  // Keep selectedPeriodId synced with active entity's periods
  useEffect(() => {
    if (periods.length === 0) {
      if (selectedPeriodId !== "") setSelectedPeriodId("");
      return;
    }
    if (!periods.some((p) => p.id === selectedPeriodId)) {
      setSelectedPeriodId(periods[0].id);
    }
  }, [periods, selectedPeriodId]);

  const fetchAll = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    const periodParam = effectivePeriodId
      ? `?periodId=${encodeURIComponent(effectivePeriodId)}`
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
  }, [activeEntityId, effectivePeriodId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const setArvaAmbient = arva?.setAmbientOverride;
  const triggerArvaReaction = arva?.triggerReaction;
  const isBalanceSheetBalanced = statements?.balanceSheet.isBalanced;

  useEffect(() => {
    if (!setArvaAmbient || isBalanceSheetBalanced === undefined) return;
    setArvaAmbient(isBalanceSheetBalanced ? "report_success" : "alert");
    return () => {
      setArvaAmbient(null);
    };
  }, [setArvaAmbient, isBalanceSheetBalanced]);

  const handleInspectBalanced = useCallback(() => {
    if (!triggerArvaReaction || !isBalanceSheetBalanced) return;
    triggerArvaReaction("presenting", {
      durationMs: 4000,
      bubble: {
        title: "Menampilkan Analisis",
        message:
          "Neraca seimbang (Aset = Liabilitas + Ekuitas). Ringkasan Laporan Keuangan siap ditinjau.",
      },
    });
  }, [triggerArvaReaction, isBalanceSheetBalanced]);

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
  const periodQuery = effectivePeriodId
    ? `&periodId=${encodeURIComponent(effectivePeriodId)}`
    : "";
  const selectedPeriodLabel = periods.find(
    (p) => p.id === effectivePeriodId,
  )?.label;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:gap-7">
      {/* Page Header & Period / Export Toolbar */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex flex-col gap-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0B57D0]">
              Pelaporan SAK EMKM &amp; Kepatuhan Pajak
            </p>
            <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.1px] text-[#1F1F1F] lg:text-[24px] lg:leading-8 lg:tracking-[-0.25px]">
              Laporan &amp; Pajak + Jejak Audit
            </h1>
            <p className="max-w-prose text-[13px] leading-[18px] text-[#444746] lg:text-[14px] lg:leading-5">
              Entitas aktif:{" "}
              <strong className="font-semibold text-[#1F1F1F]">
                {entity?.name ?? "Memuat..."}
              </strong>{" "}
              &bull;{" "}
              <span>
                {isPkp ? "PKP (PPN 11%)" : "Non-PKP (PPh Final UMKM 0,5%)"}
              </span>
            </p>
          </div>

          {/* Single Responsive Period Selector + Export Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex w-full min-w-0 items-center sm:w-auto">
              <label htmlFor="period-selector" className="sr-only">
                Periode Akuntansi
              </label>
              <select
                id="period-selector"
                data-testid="period-selector"
                aria-label="Periode Akuntansi"
                value={effectivePeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="w-full cursor-pointer appearance-none rounded-full border border-[#747775] bg-[#FFFFFF] py-[13px] pr-9 pl-4 text-[13px] font-medium leading-5 text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 sm:w-auto lg:py-[9px] lg:text-[14px] lg:leading-5"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} (
                    {p.status === "TUTUP_BUKU" ? "Tutup Buku" : "Terbuka"})
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>

            {activeEntityId && (
              <>
                <button
                  type="button"
                  data-testid="mobile-export-sheet-trigger"
                  onClick={() => setExportSheetOpen(true)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#1A73E8]/25 bg-[#E8F0FE] px-4 text-[14px] font-medium text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#D3E3FD] lg:hidden"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Unduh PDF / CSV</span>
                </button>

                <ExportPdfActions
                  entityId={activeEntityId}
                  periodQuery={periodQuery}
                />
              </>
            )}
          </div>
        </div>

        {activeEntityId && (
          <ExportCsvBar
            entityId={activeEntityId}
            periodQuery={periodQuery}
          />
        )}
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6] px-4 py-3 text-[13px] font-medium text-[#B3261E]"
        >
          {errorMsg}
        </div>
      )}

      {/* Mobile 4 Scrollable M3 Section Tabs (< 1024px) */}
      <div
        role="tablist"
        aria-label="Bagian laporan"
        className="no-scrollbar flex w-full min-w-0 items-center gap-5 overflow-x-auto border-b border-[#DADCE0] lg:hidden"
      >
        {MOBILE_TABS.map((tab) => {
          const isActive = activeMobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveMobileTab(tab.id);
                if (tab.id === "keuangan") {
                  handleInspectBalanced();
                }
              }}
              className={`relative min-h-[48px] shrink-0 whitespace-nowrap px-1 text-[13px] transition-colors duration-150 ease-out ${
                isActive
                  ? "font-semibold text-[#0B57D0]"
                  : "font-medium text-[#444746] hover:text-[#1F1F1F]"
              }`}
            >
              {tab.label}
              {isActive && (
                <motion.span
                  layoutId="report-mobile-tab-underline"
                  transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
                  className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-[#1A73E8]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 4 Single-Instance Sections (CSS visibility on mobile, all visible on >= 1024px) */}
      <div
        className={activeMobileTab === "keuangan" ? "block" : "hidden lg:block"}
      >
        <FinancialStatementsSection
          statements={statements}
          loading={loading}
          onInspectBalanced={handleInspectBalanced}
        />
      </div>

      <div
        className={activeMobileTab === "pajak" ? "block" : "hidden lg:block"}
      >
        <TaxSummarySection
          taxSummary={taxSummary}
          loading={loading}
          isPkp={isPkp}
          submittingFinalize={submittingFinalize}
          onRequestFinalize={() => void handleRequestFinalizeTax()}
        />
      </div>

      <div
        className={activeMobileTab === "regulasi" ? "block" : "hidden lg:block"}
      >
        <RegulationSearchSection />
      </div>

      <div
        className={activeMobileTab === "audit" ? "block" : "hidden lg:block"}
      >
        <AuditLogSection
          logs={logs}
          loading={loading}
          entityName={entity?.name}
        />
      </div>

      {activeEntityId && (
        <MobileExportSheet
          open={exportSheetOpen}
          onClose={() => setExportSheetOpen(false)}
          entityId={activeEntityId}
          periodQuery={periodQuery}
          periodLabel={selectedPeriodLabel}
        />
      )}
    </div>
  );
}
