"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Send,
  Upload,
  X,
} from "lucide-react";
import { AgentPanel } from "@/components/agent-panel";
import { useArvaOptional } from "@/components/arva";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { DocumentPreviewModal } from "@/components/documents/document-preview-modal";
import { useEntityWorkspace } from "@/components/entity-context";
import { ShimmerSkeleton, SPRING_GENTLE } from "@/components/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateId, formatDateTimeId, formatIdr } from "@/lib/format";
import type { SourceDocument, SourceDocumentType } from "@/types/domain";

const DOC_TYPE_LABELS: Record<SourceDocumentType, string> = {
  RECEIPT: "Nota Belanja",
  INVOICE: "Faktur Pemasok",
  TRANSFER_PROOF: "Bukti Transfer WA",
  BANK_STATEMENT: "Mutasi Bank",
  OTHER: "Dokumen Lain",
};

const FIELD_LABELS: Record<string, string> = {
  vendor: "Pemasok",
  documentDate: "Tanggal",
  invoiceNumber: "No. Dokumen",
  totalAmount: "Total Nominal",
  taxHints: "Indikasi Pajak",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ConfidenceBadge({ label, score }: { label: string; score: number }) {
  const pct = Math.round(score * 100);
  const isLow = score < 0.75;
  return (
    <span
      className={`font-metric inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-4 tabular-nums ${
        isLow
          ? "border border-[#F9AB00]/60 bg-[#FEF7E0] text-[#8A4F00]"
          : "bg-[#E6F4EA] text-[#137333]"
      }`}
    >
      {isLow && <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{label}: {pct}%</span>
    </span>
  );
}

export default function DokumenAgenPage() {
  const { context, activeEntityId, refreshContext, showNotice } = useEntityWorkspace();
  const arva = useArvaOptional();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});
  const [previewDoc, setPreviewDoc] = useState<SourceDocument | null>(null);
  const [mobileTab, setMobileTab] = useState<"dokumen" | "agen">("dokumen");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropzoneRef = useRef<HTMLLabelElement | null>(null);

  const fetchDocuments = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/documents`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat Dokumen Sumber");
      setDocuments((data.documents as SourceDocument[]) ?? []);
      setHasLoaded(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat Dokumen Sumber");
      setHasLoaded(true);
    } finally {
      setLoading(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const focusUploadDropzone = useCallback(() => {
    setMobileTab("dokumen");
    window.requestAnimationFrame(() => {
      dropzoneRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      dropzoneRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("focus") === "upload") focusUploadDropzone();
    const handleFocusEvent = () => focusUploadDropzone();
    window.addEventListener("artha-sarva:focus-upload", handleFocusEvent);
    return () => window.removeEventListener("artha-sarva:focus-upload", handleFocusEvent);
  }, [focusUploadDropzone]);

  if (!context) {
    return (
      <div className="rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6 text-[14px] leading-5 text-[#444746]">
        Memuat ruang kerja Dokumen Sumber...
      </div>
    );
  }

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (file) setErrorMsg(null);
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    if (droppedFile) {
      setSelectedFile(droppedFile);
      setErrorMsg(null);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = selectedFile ?? fileInputRef.current?.files?.[0] ?? null;
    if (!file) {
      setErrorMsg("Pilih file nota, faktur, bukti transfer, atau CSV/XLSX terlebih dahulu.");
      return;
    }
    setUploading(true);
    arva?.setActivityState("processing");
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (selectedType) formData.append("documentType", selectedType);

      const lower = file.name.toLowerCase();
      const isBankFile =
        selectedType === "BANK_STATEMENT" || lower.endsWith(".csv") || lower.endsWith(".xlsx");
      const endpoint = isBankFile
        ? `/api/entities/${activeEntityId}/bank-mutations`
        : `/api/entities/${activeEntityId}/documents`;

      const res = await fetch(endpoint, { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengunggah Dokumen Sumber");

      clearSelectedFile();
      setSelectedType("");
      showNotice(
        isBankFile
          ? `Mutasi Bank berhasil diimpor (${data.mutations?.length ?? 0} baris). Cek halaman Rekonsiliasi & Anomali.`
          : `Dokumen Sumber "${file.name}" berhasil diunggah dan diekstrak.`,
      );
      await fetchDocuments();
      arva?.triggerReaction("understanding", { durationMs: 3200 });
    } catch (err) {
      arva?.triggerReaction("alert", { durationMs: 4000 });
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah file");
    } finally {
      arva?.setActivityState(null);
      setUploading(false);
    }
  };

  const handleLoadSampleKit = async () => {
    setLoadingSample(true);
    arva?.setActivityState("processing");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/sample-kit`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat Synthetic Sample Kit");
      showNotice(
        `Sample Kit dimuat: ${data.documents?.length ?? 0} Dokumen Sumber, ${data.importedMutationCount ?? 0} Mutasi Bank BCA, dan ${data.anomalies?.length ?? 0} Anomali terdeteksi.`,
      );
      await Promise.all([fetchDocuments(), refreshContext()]);
      arva?.setActivityState(null);
    } catch (err) {
      arva?.triggerReaction("alert", { durationMs: 4000 });
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat Sample Kit");
    } finally {
      arva?.setActivityState(null);
      setLoadingSample(false);
    }
  };

  const handleDraftJournal = async (docId: string, submitForApproval: boolean) => {
    setBusyDocId(docId);
    arva?.setActivityState("processing");
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/documents/${docId}/draft-journal`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ submitForApproval }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat Draf Jurnal");
      showNotice(
        submitForApproval
          ? `Draf Jurnal ${data.journal?.entryNumber ?? ""} dibuat dan diajukan ke Gerbang Persetujuan.`
          : `Draf Jurnal ${data.journal?.entryNumber ?? ""} berhasil dibuat di Jurnal & Buku Besar.`,
      );
      await refreshContext();
      arva?.triggerReaction(submitForApproval ? "validating" : "understanding", {
        durationMs: 3200,
      });
    } catch (err) {
      arva?.triggerReaction("alert", { durationMs: 4000 });
      setErrorMsg(err instanceof Error ? err.message : "Gagal membuat Draf Jurnal");
    } finally {
      arva?.setActivityState(null);
      setBusyDocId(null);
    }
  };

  const toggleExpandDoc = (docId: string) => {
    setExpandedDocs((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0B57D0]">
            Dokumen Sumber &amp; Agen Pembukuan
          </span>
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.2px] text-[#1F1F1F] lg:text-[24px] lg:leading-8">
            Dokumen Sumber &amp; Agen Pembukuan
          </h1>
          <p className="text-[14px] leading-5 text-[#444746]">
            Entitas aktif:{" "}
            <strong className="font-semibold text-[#1F1F1F]">{context.entity.name}</strong>{" "}
            ({context.entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"}). Unggah bukti
            transaksi lalu jalankan{" "}
            <strong className="font-semibold text-[#1F1F1F]">Agen Pembukuan</strong>{" "}
            untuk menyiapkan Draf Jurnal.
          </p>
        </div>

        <Link
          href="/gerbang-persetujuan"
          className="inline-flex min-h-[40px] w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-4 py-1.5 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
        >
          <span>Gerbang Persetujuan</span>
          <span className="font-metric inline-flex min-w-5 items-center justify-center rounded-full bg-[#FEF7E0] px-1.5 py-0.5 text-[11px] font-semibold text-[#8A4F00] tabular-nums">
            {context.pendingApprovalCount}
          </span>
        </Link>
      </header>

      {/* Mobile 2-Option Material 3 Segmented Switcher (< 1024px) */}
      <div
        data-testid="mobile-doc-agent-tabs"
        role="tablist"
        aria-label="Pilih tampilan Dokumen atau Agen Pembukuan"
        className="grid min-h-[48px] grid-cols-2 overflow-hidden rounded-full border border-[#747775] bg-[#FFFFFF] lg:hidden"
      >
        <button
          type="button"
          role="tab"
          data-testid="mobile-tab-dokumen"
          aria-selected={mobileTab === "dokumen"}
          onClick={() => setMobileTab("dokumen")}
          className={`flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap border-r border-[#747775] px-2 text-[12px] font-medium leading-4 transition-colors duration-150 ease-out sm:px-3 sm:text-[13px] ${
            mobileTab === "dokumen"
              ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
              : "bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
          }`}
        >
          {mobileTab === "dokumen" && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span className="tabular-nums">Dokumen ({documents.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="mobile-tab-agen"
          aria-selected={mobileTab === "agen"}
          onClick={() => setMobileTab("agen")}
          className={`flex min-h-[48px] items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[12px] font-medium leading-4 transition-colors duration-150 ease-out sm:px-3 sm:text-[13px] ${
            mobileTab === "agen"
              ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
              : "bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
          }`}
        >
          {mobileTab === "agen" && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span>Agen Pembukuan</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] px-4 py-3 text-[13px] leading-[18px] text-[#B3261E]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Desktop 55% / 45% 2-Column Workspace (CSS-toggled on mobile so AgentPanel stays mounted) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[11fr_9fr] lg:items-start">
        <div className={mobileTab === "dokumen" ? "flex min-w-0 flex-col gap-6" : "hidden min-w-0 flex-col gap-6 lg:flex"}>
          <section
            aria-labelledby="upload-card-title"
            className="flex flex-col gap-5 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-5 lg:p-6"
          >
            <div className="flex flex-col gap-1">
              <h2 id="upload-card-title" className="text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                Unggah Dokumen Sumber
              </h2>
              <p className="text-[13px] leading-[18px] text-[#444746]">
                Pilih foto nota, PDF faktur, bukti transfer WhatsApp, atau file Mutasi
                Bank (CSV/XLSX). Bidang dengan keyakinan di bawah 75% otomatis ditandai
                untuk diperiksa.
              </p>
            </div>

            <form onSubmit={handleUpload} className="flex flex-col gap-4">
              <label
                ref={dropzoneRef}
                htmlFor="doc-file"
                tabIndex={-1}
                data-testid="document-dropzone"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors duration-150 ease-out focus:outline-2 focus:outline-[#0B57D0] focus:outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#0B57D0] ${
                  isDragging
                    ? "border-[#1A73E8] bg-[#E8F0FE]/70"
                    : "border-[#747775]/70 bg-[#F8F9FA] hover:bg-[#F1F3F4]/80"
                }`}
              >
                <input
                  id="doc-file"
                  ref={fileInputRef}
                  data-testid="document-file-input"
                  type="file"
                  accept="image/*,.pdf,.csv,.xlsx"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#D3E3FD]/70 text-[#0B57D0]">
                  <CloudUpload className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="text-[14px] font-semibold leading-5 text-[#1F1F1F]">
                  Tarik file ke sini atau pilih dari perangkat
                </span>
                <span className="text-[12px] leading-4 text-[#5F6368]">
                  JPG, PNG, PDF, CSV, atau XLSX hingga 10 MB per dokumen
                </span>
              </label>

              {selectedFile && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#E8F0FE]/60 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-[#0B57D0]" aria-hidden="true" />
                    <span className="truncate text-[13px] font-medium text-[#1F1F1F]">
                      {selectedFile.name}
                    </span>
                    <span className="font-metric shrink-0 text-[12px] text-[#444746] tabular-nums">
                      ({formatFileSize(selectedFile.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    aria-label="Hapus file terpilih"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#444746] transition-colors duration-150 ease-out hover:bg-[#D3E3FD] hover:text-[#041E49]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-[190px] flex-1">
                  <label htmlFor="doc-type" className="sr-only">Jenis Dokumen</label>
                  <select
                    id="doc-type"
                    aria-label="Jenis Dokumen"
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    className="w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] py-[13px] pr-9 pl-3 text-[14px] font-medium leading-5 text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/25 sm:py-[9px]"
                  >
                    <option value="">Pilih jenis otomatis</option>
                    <option value="RECEIPT">Nota Belanja</option>
                    <option value="INVOICE">Faktur Pemasok</option>
                    <option value="TRANSFER_PROOF">Bukti Transfer WA</option>
                    <option value="BANK_STATEMENT">Mutasi Bank (CSV/XLSX)</option>
                    <option value="OTHER">Dokumen Lain</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#5F6368]"
                    aria-hidden="true"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 py-2 text-[14px] font-medium leading-5 text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 sm:min-h-[40px]"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                  <span>Unggah Dokumen</span>
                </button>

                <button
                  type="button"
                  data-testid="sample-kit-button"
                  disabled={loadingSample}
                  onClick={handleLoadSampleKit}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-5 py-2 text-[14px] font-medium leading-5 text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60 sm:min-h-[40px]"
                >
                  {loadingSample ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileCheck2 className="h-4 w-4 text-[#0B57D0]" aria-hidden="true" />}
                  <span>Muat Sampel Nota &amp; Mutasi BCA</span>
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-4 border-t border-[#DADCE0]/70 pt-3 text-[13px] font-medium">
              <Link href="/rekonsiliasi-anomali" className="inline-flex items-center gap-1 text-[#0B57D0] hover:underline">
                <span>Lihat Rekonsiliasi &amp; Anomali</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link href="/gerbang-persetujuan" className="inline-flex items-center gap-1 text-[#444746] hover:text-[#1F1F1F] hover:underline">
                <span>Buka Gerbang Persetujuan ({context.pendingApprovalCount})</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section
            aria-labelledby="doc-list-title"
            className="flex flex-col gap-4 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-5 lg:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 id="doc-list-title" className="text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                  Daftar Dokumen Sumber
                </h2>
                {loading && (
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#5F6368]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Memuat...</span>
                  </span>
                )}
              </div>
              <span className="font-metric text-[12px] font-medium text-[#5F6368] tabular-nums">
                {hasLoaded ? `${documents.length} dokumen` : ""}
              </span>
            </div>

            {!hasLoaded && loading ? (
              <div className="flex flex-col gap-3" role="status" aria-label="Memuat daftar Dokumen Sumber...">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex flex-col gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4">
                    <ShimmerSkeleton className="h-4 w-56 max-w-full" />
                    <ShimmerSkeleton className="h-3.5 w-80 max-w-full" />
                  </div>
                ))}
              </div>
            ) : documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#BDC1C6] bg-[#F8F9FA] p-6 text-center text-[13px] leading-[18px] text-[#444746]">
                Belum ada Dokumen Sumber untuk{" "}
                <strong className="font-semibold text-[#1F1F1F]">{context.entity.name}</strong>.
                Unggah nota atau klik{" "}
                <strong className="font-semibold text-[#1F1F1F]">Muat Sampel Nota &amp; Mutasi BCA</strong>.
              </div>
            ) : (
              <div className="divide-y divide-[#DADCE0]">
                {documents.map((doc) => {
                  const ex = doc.extractedData;
                  const isBank = doc.documentType === "BANK_STATEMENT";
                  const isExpanded = Boolean(expandedDocs[doc.id]);
                  const confidencePct = ex ? Math.round(ex.overallConfidence * 100) : null;
                  const isLowConfidence = ex !== null && ex.overallConfidence < 0.75;

                  return (
                    <article key={doc.id} data-testid="document-row" className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1">
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                          {isBank ? (
                            <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[#137333]" aria-hidden="true" />
                          ) : (
                            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
                          )}
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="break-words text-[14px] font-semibold leading-5 text-[#1F1F1F] [overflow-wrap:anywhere]">
                                {doc.fileName}
                              </h3>
                              <StatusBadge variant="neutral">{DOC_TYPE_LABELS[doc.documentType]}</StatusBadge>
                              {doc.isSyntheticSample && <StatusBadge variant="info">Sampel Sintetis</StatusBadge>}
                            </div>

                            {!isBank && ex ? (
                              <div className="flex flex-wrap items-center gap-2 text-[12px] leading-4 text-[#444746]">
                                <span className="inline-flex max-w-full flex-wrap items-baseline gap-1 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1">
                                  <span>Pemasok:</span>
                                  <strong className="font-semibold text-[#1F1F1F]">{ex.vendor}</strong>
                                </span>
                                <span className="inline-flex flex-wrap items-baseline gap-1 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1">
                                  <span>Tanggal:</span>
                                  <strong className="font-metric font-semibold text-[#1F1F1F] tabular-nums">
                                    {formatDateId(ex.documentDate)}
                                  </strong>
                                </span>
                                <span className="inline-flex flex-wrap items-baseline gap-1 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1">
                                  <span>Total:</span>
                                  <strong className="font-metric font-semibold text-[#1F1F1F] tabular-nums">
                                    {formatIdr(ex.totalAmount)}
                                  </strong>
                                </span>
                              </div>
                            ) : (
                              <p className="font-metric text-[12px] leading-4 text-[#5F6368] tabular-nums">
                                Diunggah {formatDateTimeId(doc.createdAt)} • Status: {doc.status}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 sm:pl-0">
                          {isBank ? (
                            <StatusBadge variant="success">Diimpor ke Rekonsiliasi</StatusBadge>
                          ) : ex && confidencePct !== null ? (
                            <StatusBadge
                              variant={isLowConfidence ? "warning" : "success"}
                              icon={
                                isLowConfidence ? (
                                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                )
                              }
                            >
                              <span className="font-metric tabular-nums">
                                {isLowConfidence ? `Perlu Cek ${confidencePct}%` : `Akurasi ${confidencePct}%`}
                              </span>
                            </StatusBadge>
                          ) : (
                            <StatusBadge variant="neutral">{doc.status}</StatusBadge>
                          )}

                          <button
                            type="button"
                            data-testid="document-expand-toggle"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpandDoc(doc.id)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
                          >
                            <span>{isExpanded ? "Tutup Rincian" : "Rincian OCR"}</span>
                            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && !isBank && ex && (
                          <motion.div
                            key="ocr-detail"
                            initial={prefersReducedMotion ? false : { opacity: 0.01, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={SPRING_GENTLE}
                            className="mt-1 flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4"
                          >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-3">
                              <div className="text-[11px] font-medium text-[#5F6368]">Pemasok / Vendor</div>
                              <div className="mt-0.5 text-[13px] font-semibold text-[#1F1F1F]">{ex.vendor}</div>
                            </div>
                            <div className="rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-3">
                              <div className="text-[11px] font-medium text-[#5F6368]">Tanggal Dokumen</div>
                              <div className="font-metric mt-0.5 text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                                {formatDateId(ex.documentDate)}
                              </div>
                            </div>
                            <div
                              className={`rounded-lg border p-3 ${
                                ex.lowConfidenceFields.includes("invoiceNumber")
                                  ? "border-[#F9AB00] bg-[#FEF7E0]"
                                  : "border-[#DADCE0] bg-[#FFFFFF]"
                              }`}
                            >
                              <div className="text-[11px] font-medium text-[#5F6368]">No. Nota / Faktur</div>
                              <div className="font-metric mt-0.5 text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                                {ex.invoiceNumber || "-"}
                              </div>
                            </div>
                            <div className="rounded-lg border border-[#34A853]/40 bg-[#E6F4EA] p-3">
                              <div className="text-[11px] font-medium text-[#137333]">Total Nominal</div>
                              <div className="font-metric mt-0.5 text-[14px] font-semibold text-[#137333] tabular-nums">
                                {formatIdr(ex.totalAmount)}
                              </div>
                              {ex.taxAmount > 0 && (
                                <div className="font-metric text-[11px] text-[#137333] tabular-nums">
                                  Termasuk PPN {formatIdr(ex.taxAmount)}
                                </div>
                              )}
                            </div>
                          </div>

                          {ex.lineItems.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-[#DADCE0] bg-[#FFFFFF]">
                              <table className="w-full text-left text-[12px]">
                                <thead className="border-b border-[#DADCE0] bg-[#F1F3F4] text-[#444746]">
                                  <tr>
                                    <th className="px-3 py-2 font-medium">Rincian Item</th>
                                    <th className="px-3 py-2 text-right font-medium">Qty</th>
                                    <th className="px-3 py-2 text-right font-medium">Jumlah</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#DADCE0]/70">
                                  {ex.lineItems.map((item, idx) => (
                                    <tr key={`${item.name}-${item.amount}-${idx}`}>
                                      <td className="px-3 py-2 text-[#1F1F1F]">{item.name}</td>
                                      <td className="font-metric px-3 py-2 text-right text-[#444746] tabular-nums">{item.quantity}</td>
                                      <td className="font-metric px-3 py-2 text-right font-medium text-[#1F1F1F] tabular-nums">
                                        {formatIdr(item.amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {ex.taxHints.length > 0 && (
                            <div className="rounded-lg border border-[#0B57D0]/20 bg-[#E8F0FE] px-3.5 py-2.5 text-[12px] leading-4 text-[#0B57D0]">
                              <strong className="font-semibold">Indikasi Pajak:</strong> {ex.taxHints.join(" • ")}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-metric text-[11px] font-semibold text-[#444746] tabular-nums">
                              Skor Keyakinan ({confidencePct}%):
                            </span>
                            {Object.entries(ex.fieldConfidences).map(([field, score]) => (
                              <ConfidenceBadge key={field} label={FIELD_LABELS[field] ?? field} score={score} />
                            ))}
                          </div>

                          {ex.notes && <p className="text-[12px] leading-4 text-[#444746]">{ex.notes}</p>}

                          <p className="font-metric text-[11px] leading-4 text-[#5F6368] tabular-nums">
                            Diunggah {formatDateTimeId(doc.createdAt)} oleh {doc.createdBy} • Penyimpanan: {doc.storageBackend}
                          </p>

                          <div className="flex flex-col gap-2 border-t border-[#DADCE0] pt-3 sm:flex-row sm:flex-wrap sm:items-center">
                            <button
                              type="button"
                              data-testid="preview-document-button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] sm:min-h-[40px]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Pratinjau Dokumen</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyDocId === doc.id}
                              onClick={() => handleDraftJournal(doc.id, false)}
                              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60 sm:min-h-[40px]"
                            >
                              Buat Draf Jurnal
                            </button>
                            <button
                              type="button"
                              disabled={busyDocId === doc.id}
                              onClick={() => handleDraftJournal(doc.id, true)}
                              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-[13px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 sm:min-h-[40px]"
                            >
                              {busyDocId === doc.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                              <span>Ajukan ke Gerbang Persetujuan</span>
                            </button>
                          </div>
                        </motion.div>
                        )}
                      </AnimatePresence>

                      {isExpanded && isBank && (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-4 py-3 text-[12px] text-[#444746]">
                          <span>
                            File Mutasi Bank telah diproses ke daftar{" "}
                            <strong className="font-semibold text-[#1F1F1F]">Mutasi Bank</strong> ({doc.storageBackend}).
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-testid="preview-document-button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium text-[#0B57D0] transition-colors hover:bg-[#F1F3F4] sm:min-h-[36px]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Pratinjau File</span>
                            </button>
                            <Link href="/rekonsiliasi-anomali" className="inline-flex items-center gap-1 font-semibold text-[#0B57D0] hover:underline">
                              <span>Buka Rekonsiliasi Bank</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className={mobileTab === "agen" ? "flex min-w-0 flex-col" : "hidden min-w-0 flex-col lg:flex"}>
          <AgentPanel
            entityId={activeEntityId}
            entityName={context.entity.name}
            onRunFinished={async () => {
              await Promise.all([fetchDocuments(), refreshContext()]);
            }}
          />
        </div>
      </div>

      <DocumentPreviewModal
        open={Boolean(previewDoc)}
        entityId={activeEntityId}
        documentId={previewDoc?.id ?? null}
        initialDocument={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
