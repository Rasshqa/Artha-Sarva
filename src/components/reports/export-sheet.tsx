"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";

export function ExportPdfActions({
  entityId,
  periodQuery,
}: {
  entityId: string;
  periodQuery: string;
}) {
  return (
    <div className="hidden lg:flex lg:items-center lg:gap-2.5">
      <a
        href={`/api/entities/${entityId}/exports/pdf?type=financial-statements${periodQuery}`}
        data-testid="export-pdf-financial"
        className="inline-flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#1A73E8] px-5 py-2 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0]"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        <span>Unduh PDF Laporan</span>
      </a>
      <a
        href={`/api/entities/${entityId}/exports/pdf?type=tax-summary${periodQuery}`}
        data-testid="export-pdf-tax"
        className="inline-flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#747775] bg-[#FFFFFF] px-5 py-2 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
      >
        <FileText className="h-4 w-4 text-[#444746]" aria-hidden="true" />
        <span>Unduh PDF Pajak</span>
      </a>
    </div>
  );
}

export function ExportCsvBar({
  entityId,
  periodQuery,
}: {
  entityId: string;
  periodQuery: string;
}) {
  const csvLinks = [
    {
      href: `/api/entities/${entityId}/exports/csv?type=buku-besar${periodQuery}`,
      testId: "export-csv-ledger",
      label: "CSV Buku Besar",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=laba-rugi${periodQuery}`,
      testId: "export-csv-income",
      label: "CSV Laba Rugi",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=neraca${periodQuery}`,
      testId: "export-csv-balance",
      label: "CSV Neraca",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=ringkasan-pajak${periodQuery}`,
      testId: "export-csv-tax",
      label: "CSV Pajak",
    },
  ];

  return (
    <div className="hidden flex-wrap items-center gap-2 lg:flex">
      <span className="mr-1 text-[12px] font-medium text-[#5F6368]">
        Ekspor CSV:
      </span>
      {csvLinks.map((item) => (
        <a
          key={item.testId}
          href={item.href}
          data-testid={item.testId}
          className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-4 py-1.5 text-[12px] font-medium text-[#444746] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] hover:text-[#1F1F1F]"
        >
          <FileSpreadsheet
            className="h-3.5 w-3.5 text-[#137333]"
            aria-hidden="true"
          />
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}

export function MobileExportSheet({
  open,
  onClose,
  entityId,
  periodQuery,
  periodLabel,
}: {
  open: boolean;
  onClose: () => void;
  entityId: string;
  periodQuery: string;
  periodLabel?: string;
}) {
  const csvItems = [
    {
      href: `/api/entities/${entityId}/exports/csv?type=buku-besar${periodQuery}`,
      testId: "mobile-export-csv-ledger",
      label: "CSV Buku Besar",
      subtitle: "Seluruh Jurnal Terposting periode terpilih",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=laba-rugi${periodQuery}`,
      testId: "mobile-export-csv-income",
      label: "CSV Laba Rugi",
      subtitle: "Rincian Pendapatan, Beban, dan Laba Bersih",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=neraca${periodQuery}`,
      testId: "mobile-export-csv-balance",
      label: "CSV Neraca",
      subtitle: "Posisi Aset, Liabilitas, dan Ekuitas",
    },
    {
      href: `/api/entities/${entityId}/exports/csv?type=ringkasan-pajak${periodQuery}`,
      testId: "mobile-export-csv-tax",
      label: "CSV Ringkasan Pajak",
      subtitle: "Perhitungan PPh Final 0,5% atau PPN 11%",
    },
  ];

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Unduh Laporan & Data"
      description={
        periodLabel
          ? `Periode ${periodLabel} • Format PDF siap cetak & CSV arsip`
          : "Pilih dokumen PDF siap cetak atau data mentah CSV."
      }
      maxWidthClass="max-w-lg"
      testId="mobile-export-sheet"
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2.5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
            Dokumen PDF Siap Cetak
          </p>
          <a
            href={`/api/entities/${entityId}/exports/pdf?type=financial-statements${periodQuery}`}
            data-testid="mobile-export-pdf-financial"
            onClick={onClose}
            className="inline-flex min-h-[48px] w-full items-center justify-between gap-3 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0]"
          >
            <span className="inline-flex items-center gap-2.5">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Unduh PDF Laporan Keuangan</span>
            </span>
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>

          <a
            href={`/api/entities/${entityId}/exports/pdf?type=tax-summary${periodQuery}`}
            data-testid="mobile-export-pdf-tax"
            onClick={onClose}
            className="inline-flex min-h-[48px] w-full items-center justify-between gap-3 rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
          >
            <span className="inline-flex items-center gap-2.5">
              <FileText
                className="h-4 w-4 shrink-0 text-[#444746]"
                aria-hidden="true"
              />
              <span>Unduh PDF Ringkasan Pajak</span>
            </span>
            <Download
              className="h-4 w-4 shrink-0 text-[#5F6368]"
              aria-hidden="true"
            />
          </a>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
            Data Mentah CSV
          </p>
          <div className="flex flex-col gap-2">
            {csvItems.map((item) => (
              <a
                key={item.testId}
                href={item.href}
                data-testid={item.testId}
                onClick={onClose}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] px-4 py-2.5 transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <FileSpreadsheet
                    className="h-4 w-4 shrink-0 text-[#137333]"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-[#1F1F1F]">
                      {item.label}
                    </span>
                    <span className="block truncate text-[12px] text-[#5F6368]">
                      {item.subtitle}
                    </span>
                  </span>
                </span>
                <Download
                  className="h-4 w-4 shrink-0 text-[#5F6368]"
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
