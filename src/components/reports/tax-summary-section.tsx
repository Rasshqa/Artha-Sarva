"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, ExternalLink, Send, ShieldCheck } from "lucide-react";
import { AnimatedRupiah, ShimmerSkeleton } from "@/components/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTimeId, formatIdr } from "@/lib/format";
import type { TaxRegulationCitation, TaxSummary } from "@/types/domain";

const CATEGORY_LABELS: Record<TaxRegulationCitation["category"], string> = {
  PP_55_2022: "PP 55/2022",
  UU_HPP: "UU HPP",
  PMK_PPN: "PMK PPN",
  SAK_EMKM: "SAK EMKM",
};

export function TaxSummarySection({
  taxSummary,
  loading,
  isPkp,
  submittingFinalize,
  onRequestFinalize,
}: {
  taxSummary: TaxSummary | null;
  loading: boolean;
  isPkp: boolean;
  submittingFinalize: boolean;
  onRequestFinalize: () => void;
}) {
  const statusVariant =
    taxSummary?.status === "FINALIZED"
      ? "success"
      : taxSummary?.status === "PENDING_APPROVAL"
        ? "warning"
        : "neutral";

  const statusLabel =
    taxSummary?.status === "FINALIZED"
      ? "Difinalisasi"
      : taxSummary?.status === "PENDING_APPROVAL"
        ? "Menunggu Persetujuan"
        : "Draf (Belum Difinalisasi)";

  return (
    <section
      data-testid="tax-summary-section"
      aria-labelledby="ringkasan-pajak-title"
      className="overflow-hidden rounded-2xl border border-[#DADCE0] bg-[#FFFFFF]"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#DADCE0] px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="ringkasan-pajak-title"
              className="flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[#0B57D0]"
                aria-hidden="true"
              />
              <span>
                Ringkasan Pajak ({isPkp ? "PKP: PPN 11%" : "Non-PKP: PPh Final UMKM 0,5%"})
              </span>
            </h2>
            {taxSummary && (
              <StatusBadge
                testId="tax-summary-status"
                variant={statusVariant}
              >
                {statusLabel}
              </StatusBadge>
            )}
          </div>
          <p
            className="text-[13px] leading-[18px] text-[#444746]"
            data-testid="tax-regime-summary"
          >
            {isPkp
              ? "Rezim PKP: Ringkasan PPN Masukan (1140) vs. PPN Keluaran (2120) berdasarkan UU HPP dan PMK PPN."
              : "Rezim Non-PKP: Perhitungan PPh Final UMKM 0,5% berdasarkan PP 55/2022 dengan pemantauan batas Rp500 juta/tahun WP Orang Pribadi."}
          </p>
        </div>

        {taxSummary && (
          <div className="shrink-0">
            {taxSummary.status === "PENDING_APPROVAL" ? (
              <Link
                href="/gerbang-persetujuan"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#F9AB00] bg-[#FEF7E0] px-5 py-2 text-[14px] font-medium text-[#8A4F00] transition-colors duration-150 ease-out hover:bg-[#FDE9B0] lg:min-h-[40px] lg:w-auto"
              >
                <span>Tinjau di Gerbang Persetujuan</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            ) : taxSummary.status === "FINALIZED" ? (
              <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-4 py-1.5 text-[12px] font-medium text-[#137333]">
                Disetujui oleh{" "}
                <strong className="mx-1 font-semibold">
                  {taxSummary.finalizedBy}
                </strong>{" "}
                pada{" "}
                <span className="font-metric ml-1 tabular-nums">
                  {taxSummary.finalizedAt
                    ? formatDateTimeId(taxSummary.finalizedAt)
                    : "-"}
                </span>
              </span>
            ) : (
              <button
                type="button"
                disabled={submittingFinalize}
                onClick={onRequestFinalize}
                data-testid="request-finalize-tax-button"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 py-2 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[40px] lg:w-auto"
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {submittingFinalize
                    ? "Mengirim..."
                    : "Ajukan Finalisasi Pajak"}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {loading || !taxSummary ? (
        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4 lg:p-6" role="status" aria-label="Menghitung Ringkasan Pajak...">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex flex-col gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
              <ShimmerSkeleton className="h-3.5 w-24" />
              <ShimmerSkeleton className="h-6 w-32" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-5 p-5 lg:p-6">
          {/* 4-Metric Summary Strip */}
          {taxSummary.taxRegime === "PPH_FINAL_UMKM" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  Omzet Periode Ini
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah value={taxSummary.periodGrossTurnover} />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  Omzet Kumulatif Tahunan
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah value={taxSummary.cumulativeAnnualTurnover} />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  DPP Kena Pajak (Bebas: {formatIdr(taxSummary.exemptTurnover)})
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah value={taxSummary.taxableBase} />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#137333]/25 bg-[#E6F4EA] p-4">
                <p className="text-[12px] font-semibold leading-4 text-[#137333]">
                  PPh Final 0,5% Terutang
                </p>
                <p className="font-metric text-[22px] font-semibold leading-7 text-[#137333] tabular-nums">
                  <AnimatedRupiah
                    value={taxSummary.netTaxPayable}
                    testId="tax-net-payable-value"
                  />
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  DPP Penjualan Periode
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah value={taxSummary.periodGrossTurnover} />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  PPN Keluaran (2120)
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah
                    value={taxSummary.ppnKeluaran}
                    testId="ppn-keluaran-value"
                  />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                <p className="text-[12px] font-medium leading-4 text-[#444746]">
                  PPN Masukan (1140)
                </p>
                <p className="font-metric text-[18px] font-semibold leading-6 text-[#1F1F1F] tabular-nums">
                  <AnimatedRupiah
                    value={taxSummary.ppnMasukan}
                    testId="ppn-masukan-value"
                  />
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#137333]/25 bg-[#E6F4EA] p-4">
                <p className="text-[12px] font-semibold leading-4 text-[#137333]">
                  {taxSummary.ppnPosition === "KURANG_BAYAR"
                    ? "PPN Kurang Bayar"
                    : taxSummary.ppnPosition === "LEBIH_BAYAR"
                      ? "PPN Lebih Bayar"
                      : "PPN Nihil"}
                </p>
                <p className="font-metric text-[22px] font-semibold leading-7 text-[#137333] tabular-nums">
                  <AnimatedRupiah
                    value={Math.abs(taxSummary.netTaxPayable)}
                    testId="tax-net-payable-value"
                  />
                </p>
              </div>
            </div>
          )}

          {/* Calculation Explanation */}
          <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-4 py-3 text-[13px] leading-[18px] text-[#444746]">
            <strong className="font-semibold text-[#1F1F1F]">
              Catatan Perhitungan:{" "}
            </strong>
            {taxSummary.calculationNotes}
          </div>

          {/* Clickable Citations */}
          <div className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
              <BookOpen className="h-4 w-4 text-[#0B57D0]" aria-hidden="true" />
              <span>
                Dasar Hukum &amp; Referensi Regulasi Terverifikasi (
                {taxSummary.citations.length})
              </span>
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {taxSummary.citations.map((cite) => (
                <a
                  key={cite.id}
                  href={cite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="tax-citation-link"
                  className="group flex flex-col justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 transition-colors duration-150 ease-out hover:border-[#1A73E8] hover:bg-[#F8F9FA]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B57D0]">
                        {CATEGORY_LABELS[cite.category]}
                      </span>
                      <ExternalLink
                        className="h-4 w-4 shrink-0 text-[#5F6368] group-hover:text-[#0B57D0]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 text-[13px] font-semibold leading-5 text-[#1F1F1F] group-hover:text-[#0B57D0]">
                      {cite.code} &bull; {cite.title}
                    </p>
                    <p className="mt-1 text-[12px] leading-[18px] text-[#444746]">
                      {cite.summary}
                    </p>
                  </div>
                  <p className="font-metric text-[11px] leading-4 text-[#5F6368]">
                    {cite.articleRef}
                  </p>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
