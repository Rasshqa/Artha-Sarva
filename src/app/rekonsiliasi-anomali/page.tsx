"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Upload,
  Wrench,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import {
  AnimatedCounter,
  ShimmerSkeleton,
  StaggerContainer,
  StaggerItem,
} from "@/components/motion";
import { PembukuanSwitcher } from "@/components/pembukuan-switcher";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { formatDateId, formatIdr } from "@/lib/format";
import type {
  Anomaly,
  AnomalyClass,
  AnomalySeverity,
  BankMutation,
  ReconciliationStatus,
} from "@/types/domain";

const ANOMALY_CLASS_LABELS: Record<AnomalyClass, string> = {
  DUPLICATE_DOCUMENT_OR_TX: "Duplikat Dokumen/Transaksi",
  BANK_MUTATION_MISMATCH: "Selisih Mutasi Bank",
  UNBALANCED_JOURNAL_OR_LEDGER: "Ketidakseimbangan Jurnal/Neraca",
  UNUSUAL_TRANSACTION: "Transaksi Tidak Wajar",
  MISCLASSIFICATION_OR_TAX_RISK: "Potensi Salah Klasifikasi Akun/Pajak",
};

const SEVERITY_CONFIG: Record<
  AnomalySeverity,
  { label: string; variant: StatusBadgeVariant; borderClass: string }
> = {
  KRITIS: {
    label: "Kritis",
    variant: "error",
    borderClass: "border-l-4 border-l-[#EA4335]",
  },
  PERINGATAN: {
    label: "Peringatan",
    variant: "warning",
    borderClass: "border-l-4 border-l-[#F9AB00]",
  },
  INFO: {
    label: "Info",
    variant: "info",
    borderClass: "border-l-4 border-l-[#1A73E8]",
  },
};

const RECON_STATUS_CONFIG: Record<
  ReconciliationStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  MATCHED: { label: "Cocok", variant: "success" },
  MISMATCHED: { label: "Selisih", variant: "error" },
  UNMATCHED: { label: "Belum Tercatat", variant: "warning" },
};

function renderReconIcon(status: ReconciliationStatus) {
  if (status === "MATCHED") {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (status === "MISMATCHED") {
    return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

function renderSeverityIcon(severity: AnomalySeverity) {
  if (severity === "KRITIS") {
    return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (severity === "PERINGATAN") {
    return <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  return <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

function formatSignedMutationAmount(mutation: BankMutation): string {
  const sign = mutation.direction === "CR" ? "+" : "-";
  return `${sign} ${formatIdr(Math.abs(mutation.amount))}`;
}

function formatAnomalyDescription(description: string): string {
  return description
    .replace(/\btaxHints\b/g, "Indikasi Pajak")
    .replace(/\binvoiceNumber\b/g, "No. Faktur")
    .replace(/\bdocumentDate\b/g, "Tanggal Dokumen")
    .replace(/\btotalAmount\b/g, "Total Nominal")
    .replace(/\bvendor\b/g, "Pemasok");
}

function getMutationAmountColor(mutation: BankMutation): string {
  if (mutation.direction === "CR") return "text-[#137333]";
  if (mutation.reconciliationStatus === "MISMATCHED") return "text-[#B3261E]";
  return "text-[#1F1F1F]";
}

export default function RekonsiliasiAnomaliPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const [mutations, setMutations] = useState<BankMutation[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [runningRecon, setRunningRecon] = useState(false);
  const [runningDetect, setRunningDetect] = useState(false);
  const [proposingId, setProposingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchData = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [mutRes, anomRes] = await Promise.all([
        fetch(`/api/entities/${activeEntityId}/bank-mutations`, {
          cache: "no-store",
        }),
        fetch(`/api/entities/${activeEntityId}/anomalies`, {
          cache: "no-store",
        }),
      ]);
      const mutData = await mutRes.json();
      const anomData = await anomRes.json();
      if (!mutRes.ok) {
        throw new Error(mutData.error || "Gagal memuat Mutasi Bank");
      }
      if (!anomRes.ok) {
        throw new Error(anomData.error || "Gagal memuat daftar Anomali");
      }
      setMutations((mutData.mutations as BankMutation[]) ?? []);
      setAnomalies((anomData.anomalies as Anomaly[]) ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuat data Rekonsiliasi Bank dan Anomali",
      );
    } finally {
      setLoading(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  if (!context) {
    return (
      <div
        role="status"
        aria-label="Memuat Rekonsiliasi Bank & Anomali..."
        className="mx-auto flex max-w-6xl flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-6"
      >
        <ShimmerSkeleton className="h-6 w-60" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <ShimmerSkeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
        <ShimmerSkeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  const matchedCount = mutations.filter(
    (m) => m.reconciliationStatus === "MATCHED",
  ).length;
  const mismatchedCount = mutations.filter(
    (m) => m.reconciliationStatus === "MISMATCHED",
  ).length;
  const unmatchedCount = mutations.filter(
    (m) => m.reconciliationStatus === "UNMATCHED",
  ).length;
  const openAnomalyCount = anomalies.filter(
    (a) => a.status === "OPEN" || a.status === "CORRECTION_PROPOSED",
  ).length;

  const summaryCards = [
    {
      label: "Cocok",
      count: matchedCount,
      testId: "recon-matched-count",
      dotClass: "bg-[#34A853]",
      textClass: "text-[#137333]",
    },
    {
      label: "Selisih",
      count: mismatchedCount,
      testId: "recon-mismatched-count",
      dotClass: "bg-[#EA4335]",
      textClass: "text-[#B3261E]",
    },
    {
      label: "Belum Tercatat",
      count: unmatchedCount,
      testId: "recon-unmatched-count",
      dotClass: "bg-[#F9AB00]",
      textClass: "text-[#8A4F00]",
    },
    {
      label: "Anomali Terbuka",
      count: openAnomalyCount,
      testId: "recon-anomaly-count",
      dotClass: openAnomalyCount > 0 ? "bg-[#EA4335]" : "bg-[#F9AB00]",
      textClass: "text-[#8A4F00]",
    },
  ];

  const activePeriodLabel = context.periods[0]?.label ?? "Periode Aktif";
  const bankAccount =
    context.accounts.find((acc) => acc.isCashOrBank && /bank/i.test(acc.name)) ??
    context.accounts.find((acc) => acc.isCashOrBank);
  const bankHeaderLabel = bankAccount
    ? `${bankAccount.code} ${bankAccount.name}`
    : "Rekening Bank Entitas";

  const handleImportBank = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setErrorMsg("Pilih file Mutasi Bank CSV atau XLSX terlebih dahulu.");
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/entities/${activeEntityId}/bank-mutations`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mem-parsing file Mutasi Bank");
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSelectedFileName("");
      showNotice(
        `Berhasil mengimpor ${data.mutations?.length ?? 0} baris Mutasi Bank dari ${file.name}.`,
      );
      await Promise.all([fetchData(), refreshContext()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengimpor Mutasi Bank",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRunReconciliation = async () => {
    setRunningRecon(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/reconciliation/run`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menjalankan Rekonsiliasi Bank");
      }
      const s = data.summary;
      showNotice(
        `Rekonsiliasi Bank selesai: ${s?.matched ?? 0} cocok, ${s?.mismatched ?? 0} selisih, ${s?.unmatched ?? 0} belum tercatat.`,
      );
      await Promise.all([fetchData(), refreshContext()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menjalankan Rekonsiliasi Bank",
      );
    } finally {
      setRunningRecon(false);
    }
  };

  const handleDetectAnomalies = async () => {
    setRunningDetect(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/anomalies/detect`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memindai 5 kelas Anomali");
      }
      showNotice(
        `Pemindaian 5 kelas Anomali selesai: ${data.anomalies?.length ?? 0} Anomali terdeteksi.`,
      );
      await Promise.all([fetchData(), refreshContext()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memindai Anomali",
      );
    } finally {
      setRunningDetect(false);
    }
  };

  const handleProposeCorrection = async (anomalyId: string) => {
    setProposingId(anomalyId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/anomalies/${anomalyId}/propose-correction`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengajukan Jurnal Koreksi");
      }
      showNotice(
        "Usulan Jurnal Koreksi telah dibuat dan dikirim ke Gerbang Persetujuan (Buku Besar belum berubah).",
      );
      await Promise.all([fetchData(), refreshContext()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengajukan Jurnal Koreksi",
      );
    } finally {
      setProposingId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 lg:gap-7">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.1px] text-[#1F1F1F] lg:text-[24px] lg:leading-8 lg:tracking-[-0.25px]">
          <span className="lg:hidden">Pembukuan</span>
          <span className="hidden lg:inline">Rekonsiliasi &amp; Anomali</span>
        </h1>
        <p className="text-[13px] leading-[18px] text-[#444746] lg:hidden">
          Catatan buku besar resmi dan pencocokan mutasi bank.
        </p>
        <p className="hidden text-[14px] leading-5 text-[#444746] lg:block">
          Cocokkan catatan rekening bank dengan pembukuan{" "}
          <span className="font-medium text-[#1F1F1F]">
            {context.entity.name}
          </span>{" "}
          dan periksa transaksi yang perlu perhatian.
        </p>
      </section>

      {/* Mobile Pembukuan Segmented Switcher */}
      <PembukuanSwitcher />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] px-4 py-3 text-[13px] font-medium text-[#B3261E]"
        >
          {errorMsg}
        </div>
      )}

      {/* 4 Semantic KPI Summary Cards (4 columns desktop, 2x2 mobile) */}
      <section aria-label="Ringkasan status rekonsiliasi">
        <StaggerContainer className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4 lg:gap-4">
        {summaryCards.map((card) => (
          <StaggerItem key={card.testId} className="h-full min-w-0">
          <div
            className="flex h-full items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-3.5 transition-colors hover:border-[#BDC1C6] lg:p-4"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${card.dotClass}`}
                aria-hidden="true"
              />
              <span
                className={`truncate text-[12px] font-semibold leading-4 lg:text-[14px] lg:leading-5 ${card.textClass}`}
              >
                {card.label}
              </span>
            </div>
            <span
              className={`font-metric shrink-0 text-[18px] font-semibold leading-6 tabular-nums lg:text-[22px] lg:leading-7 ${card.textClass}`}
            >
              <AnimatedCounter value={card.count} testId={card.testId} />
            </span>
          </div>
          </StaggerItem>
        ))}
        </StaggerContainer>
      </section>

      {/* Single Responsive Import & Action Toolbar */}
      <section
        aria-label="Alat impor dan rekonsiliasi mutasi"
        className="flex flex-col gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 xl:flex-row xl:items-center xl:justify-between"
      >
        <form
          onSubmit={handleImportBank}
          className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
            <label
              htmlFor="bank-import-input"
              className="shrink-0 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
            >
              Impor Mutasi Bank (CSV/XLSX)
            </label>
            <input
              id="bank-import-input"
              ref={fileInputRef}
              data-testid="bank-import-input"
              type="file"
              accept=".csv,.xlsx"
              aria-label="Impor Mutasi Bank CSV atau XLSX"
              onChange={(e) => setSelectedFileName(e.target.files?.[0]?.name ?? "")}
              className="sr-only"
            />
            <label
              htmlFor="bank-import-input"
              className="inline-flex h-12 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-[#747775] bg-[#F8F9FA] px-2.5 text-[13px] text-[#444746] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] sm:w-60 lg:h-10"
            >
              <span className="shrink-0 rounded-full bg-[#E8F0FE] px-3 py-1 text-[12px] font-medium text-[#0B57D0]">
                Pilih File
              </span>
              <span className="min-w-0 truncate text-[12px] text-[#444746]">
                {selectedFileName || "Belum ada file dipilih"}
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={uploading}
            data-testid="bank-import-submit"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60 lg:min-h-[40px]"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{uploading ? "Mengimpor..." : "Impor File"}</span>
          </button>
        </form>

        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={handleDetectAnomalies}
            disabled={runningDetect}
            data-testid="detect-anomalies-button"
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60 lg:min-h-[40px]"
          >
            {runningDetect ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-[#444746]" aria-hidden="true" />
            )}
            <span>{runningDetect ? "Memindai..." : "Deteksi Anomali"}</span>
          </button>

          <button
            type="button"
            onClick={handleRunReconciliation}
            disabled={runningRecon}
            data-testid="run-reconciliation-button"
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[40px]"
          >
            {runningRecon ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {runningRecon ? "Menjalankan..." : "Jalankan Rekonsiliasi"}
            </span>
          </button>
        </div>
      </section>

      {/* Mutasi Bank Section (Desktop Table + Mobile Stacked Cards) */}
      <section
        data-testid="bank-mutations-section"
        aria-labelledby="mutasi-bank-title"
        className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
      >
        <div className="flex flex-col gap-2 border-b border-[#DADCE0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
          <div className="flex items-center gap-2">
            <h2
              id="mutasi-bank-title"
              className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              Mutasi Bank
            </h2>
            <span className="font-metric rounded-full bg-[#F1F3F4] px-2.5 py-0.5 text-[12px] font-medium text-[#444746] tabular-nums">
              {mutations.length}
            </span>
            {loading && (
              <Loader2
                className="h-4 w-4 animate-spin text-[#5F6368]"
                aria-label="Memuat mutasi bank"
              />
            )}
          </div>

          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#F1F3F4] px-3 py-1 text-[12px] font-medium text-[#444746]">
            <Landmark className="h-3.5 w-3.5 text-[#5F6368]" aria-hidden="true" />
            <span>
              {bankHeaderLabel} &bull; {activePeriodLabel}
            </span>
          </span>
        </div>

        {mutations.length === 0 ? (
          <div className="p-5 text-[14px] leading-5 text-[#444746] lg:p-6">
            Belum ada Mutasi Bank untuk Entitas ini. Unggah file CSV atau XLSX
            di atas, atau muat Sample Kit di halaman{" "}
            <Link
              href="/dokumen-agen"
              className="font-medium text-[#0B57D0] hover:underline"
            >
              Dokumen &amp; Agen
            </Link>
            .
          </div>
        ) : (
          <>
            {/* Desktop Google Sheets Table (>= 1024px) */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#DADCE0] bg-[#F1F3F4]">
                    <th scope="col" className="w-36 px-6 py-3 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
                      Tanggal
                    </th>
                    <th scope="col" className="px-4 py-3 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
                      Keterangan Rekening
                    </th>
                    <th scope="col" className="w-44 px-4 py-3 text-right text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
                      Nominal (Rp)
                    </th>
                    <th scope="col" className="w-40 px-4 py-3 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-3 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
                      Catatan Pencocokan
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {mutations.map((m) => {
                    const st = RECON_STATUS_CONFIG[m.reconciliationStatus];
                    const noteText =
                      m.reconciliationNote ||
                      (m.matchedJournalEntryNumber
                        ? `Cocok dengan Jurnal ${m.matchedJournalEntryNumber}`
                        : "Belum ada Draf Jurnal terkait");

                    return (
                      <tr
                        key={m.id}
                        className="h-[48px] border-b border-[#DADCE0] transition-colors duration-150 ease-out last:border-b-0 hover:bg-[#F1F3F4]/50"
                      >
                        <td className="px-6 py-3 whitespace-nowrap">
                          <div className="font-metric text-[13px] text-[#444746] tabular-nums">
                            {formatDateId(m.mutationDate)}
                          </div>
                          <div className="text-[11px] text-[#5F6368]">
                            {m.bankName}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-[14px] font-medium leading-5 text-[#1F1F1F]">
                            {m.description}
                          </div>
                          {m.referenceNo && (
                            <div className="font-metric text-[11px] text-[#5F6368] tabular-nums">
                              Ref: {m.referenceNo}
                            </div>
                          )}
                        </td>
                        <td
                          className={`font-metric px-4 py-3 text-right text-[13px] font-medium tabular-nums whitespace-nowrap ${getMutationAmountColor(m)}`}
                        >
                          {formatSignedMutationAmount(m)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge
                            variant={st.variant}
                            icon={renderReconIcon(m.reconciliationStatus)}
                          >
                            {st.label}
                          </StatusBadge>
                        </td>
                        <td className="px-6 py-3 text-[13px] leading-[18px] text-[#444746]">
                          {noteText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Mutasi Bank Cards (< 1024px) */}
            <div className="flex flex-col gap-2.5 bg-[#F8F9FA] p-3 lg:hidden">
              {mutations.map((m) => {
                const st = RECON_STATUS_CONFIG[m.reconciliationStatus];
                const noteText =
                  m.reconciliationNote ||
                  (m.matchedJournalEntryNumber
                    ? `Cocok dengan Jurnal ${m.matchedJournalEntryNumber}`
                    : "");

                return (
                  <article
                    key={m.id}
                    className="flex flex-col gap-2 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium leading-5 text-[#1F1F1F]">
                          <span className="font-metric text-[#444746] tabular-nums">
                            {formatDateId(m.mutationDate)}
                          </span>{" "}
                          &bull; {m.description}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[#5F6368]">
                          {m.bankName}
                          {m.referenceNo ? ` • Ref: ${m.referenceNo}` : ""}
                        </p>
                      </div>
                      <span
                        className={`font-metric shrink-0 text-[14px] font-semibold tabular-nums whitespace-nowrap ${getMutationAmountColor(m)}`}
                      >
                        {formatSignedMutationAmount(m)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        variant={st.variant}
                        icon={renderReconIcon(m.reconciliationStatus)}
                      >
                        {st.label}
                      </StatusBadge>
                    </div>

                    {noteText && (
                      <p className="text-[12px] leading-4 text-[#444746]">
                        {noteText}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Daftar Anomali Section (Single Responsive <article> per anomaly) */}
      <section aria-labelledby="daftar-anomali-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2
              id="daftar-anomali-title"
              className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              Daftar Anomali
            </h2>
            <span className="text-[12px] font-medium text-[#444746] tabular-nums">
              {openAnomalyCount} perlu tinjauan
            </span>
          </div>

          <Link
            href="/gerbang-persetujuan"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0B57D0] hover:underline"
          >
            <span>
              Gerbang Persetujuan ({context.pendingApprovalCount} menunggu)
            </span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {anomalies.length === 0 ? (
          <div className="rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-5 text-[14px] leading-5 text-[#444746]">
            Tidak ada Anomali terbuka. Klik{" "}
            <strong className="font-semibold text-[#1F1F1F]">
              Deteksi Anomali
            </strong>{" "}
            untuk memeriksa duplikat, selisih mutasi bank, keseimbangan jurnal,
            transaksi tidak wajar, dan risiko klasifikasi akun/pajak.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {anomalies.map((anom) => {
              const sev = SEVERITY_CONFIG[anom.severity];
              const isProposed = anom.status === "CORRECTION_PROPOSED";
              const isResolved = anom.status === "RESOLVED";
              const isDismissed = anom.status === "DISMISSED";

              return (
                <article
                  key={anom.id}
                  data-testid="anomaly-card"
                  className={`flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 lg:flex-row lg:items-center lg:justify-between lg:p-5 ${sev.borderClass}`}
                >
                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        variant={sev.variant}
                        icon={renderSeverityIcon(anom.severity)}
                      >
                        {sev.label}
                      </StatusBadge>
                      <StatusBadge variant="neutral">
                        {ANOMALY_CLASS_LABELS[anom.anomalyClass]}
                      </StatusBadge>
                      {isProposed && (
                        <StatusBadge
                          variant="success"
                          icon={
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          }
                        >
                          Diajukan ke Gerbang Persetujuan
                        </StatusBadge>
                      )}
                      {isResolved && (
                        <StatusBadge variant="success">Selesai</StatusBadge>
                      )}
                      {isDismissed && (
                        <StatusBadge variant="neutral">Diabaikan</StatusBadge>
                      )}
                    </div>

                    <h3 className="text-[15px] font-semibold leading-5 text-[#1F1F1F] lg:text-[16px] lg:leading-6">
                      {anom.title}
                    </h3>

                    <p className="max-w-prose text-[13px] leading-[18px] text-[#444746] lg:text-[14px] lg:leading-5">
                      {formatAnomalyDescription(anom.description)}
                    </p>
                  </div>

                  <div className="w-full shrink-0 lg:w-auto">
                    {isProposed ? (
                      <Link
                        href="/gerbang-persetujuan"
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-full border border-[#137333]/30 bg-[#E6F4EA] px-5 text-center text-[14px] font-medium text-[#137333] transition-colors duration-150 ease-out hover:bg-[#CEEAD6] lg:min-h-[44px] lg:w-auto"
                      >
                        <span>Tinjau di Gerbang Persetujuan</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </Link>
                    ) : isResolved || isDismissed ? null : (
                      <button
                        type="button"
                        data-testid="propose-correction-button"
                        disabled={proposingId === anom.id}
                        onClick={() => handleProposeCorrection(anom.id)}
                        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-center text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60 lg:min-h-[44px] lg:w-auto"
                      >
                        {proposingId === anom.id ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wrench className="h-4 w-4 shrink-0 text-[#444746]" aria-hidden="true" />
                        )}
                        <span>Ajukan Koreksi ke Gerbang Persetujuan</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
