"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { StatusBadge } from "@/components/ui/status-badge";
import { getPreviewKind } from "@/lib/document-preview";
import { formatDateId, formatIdr } from "@/lib/format";
import type { JournalEntry, SourceDocument } from "@/types/domain";

interface DocumentPreviewModalProps {
  open: boolean;
  entityId: string;
  documentId: string | null;
  initialDocument?: SourceDocument | null;
  proposedJournal?: JournalEntry | null;
  onClose: () => void;
}

const DOC_TYPE_LABELS = {
  RECEIPT: "Nota Belanja",
  INVOICE: "Faktur Pemasok",
  TRANSFER_PROOF: "Bukti Transfer WA",
  BANK_STATEMENT: "Mutasi Bank",
  OTHER: "Dokumen Lain",
} as const;

export function DocumentPreviewModal({
  open,
  entityId,
  documentId,
  initialDocument = null,
  proposedJournal = null,
  onClose,
}: DocumentPreviewModalProps) {
  const [doc, setDoc] = useState<SourceDocument | null>(initialDocument);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !documentId) {
      setDoc(null);
      setDocError(null);
      setTextContent(null);
      setFileError(null);
      return;
    }

    if (initialDocument && initialDocument.id === documentId) {
      setDoc(initialDocument);
      setDocError(null);
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setDocError(null);
    setDoc(null);

    fetch(`/api/entities/${entityId}/documents/${documentId}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          document?: SourceDocument;
          error?: string;
        };
        if (!res.ok || !data.document) {
          throw new Error(data.error || "Gagal memuat detail Dokumen Sumber");
        }
        if (!cancelled) {
          setDoc(data.document);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDocError(
            err instanceof Error
              ? err.message
              : "Gagal memuat detail Dokumen Sumber",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDoc(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, entityId, documentId, initialDocument]);

  const fileUrl =
    documentId && entityId
      ? `/api/entities/${entityId}/documents/${documentId}/file`
      : null;
  const previewKind = doc ? getPreviewKind(doc.mimeType) : "unsupported";

  useEffect(() => {
    if (!open || !doc || !fileUrl || previewKind !== "text") {
      setTextContent(null);
      setFileError(null);
      setLoadingText(false);
      return;
    }

    let cancelled = false;
    setLoadingText(true);
    setFileError(null);

    fetch(fileUrl, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error || "Gagal memuat isi file Dokumen Sumber");
        }
        return res.text();
      })
      .then((text) => {
        if (!cancelled) setTextContent(text);
      })
      .catch((err) => {
        if (!cancelled) {
          setFileError(
            err instanceof Error
              ? err.message
              : "Gagal memuat isi file Dokumen Sumber",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, doc, fileUrl, previewKind]);

  const ex = doc?.extractedData ?? null;
  const canOpenInline = doc !== null && previewKind !== "unsupported" && fileUrl;

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={doc?.fileName ?? "Pratinjau Dokumen Sumber"}
      description="Bandingkan file asli Dokumen Sumber secara berdampingan dengan hasil ekstraksi dan usulan Debit/Kredit."
      maxWidthClass="max-w-[1080px]"
      testId="document-preview-modal"
    >
      {loadingDoc ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-8 text-[14px] text-[#444746]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B57D0]" aria-hidden="true" />
          <span>Memuat Dokumen Sumber...</span>
        </div>
      ) : docError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] p-4 text-[13px] font-medium text-[#B3261E]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{docError}</span>
        </div>
      ) : doc ? (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant="neutral">
                {DOC_TYPE_LABELS[doc.documentType]}
              </StatusBadge>
              <StatusBadge variant="info">{doc.mimeType}</StatusBadge>
              <StatusBadge variant="neutral">{doc.storageBackend}</StatusBadge>
            </div>
            {canOpenInline && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#0B57D0] transition-colors hover:bg-[#F1F3F4] lg:min-h-[38px]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Buka File Asli</span>
              </a>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left pane: Authorized inline file viewer */}
            <div
              data-testid="document-preview-pane"
              className="flex min-w-0 flex-col gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3"
            >
              <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>File Asli</span>
              </div>

              {previewKind === "image" && fileUrl ? (
                <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fileUrl}
                    alt={`Pratinjau ${doc.fileName}`}
                    data-testid="document-preview-image"
                    className="max-h-[440px] min-h-[160px] w-full rounded object-contain"
                    onError={() =>
                      setFileError("Gagal menampilkan gambar Dokumen Sumber.")
                    }
                  />
                </div>
              ) : previewKind === "pdf" && fileUrl ? (
                <iframe
                  src={fileUrl}
                  title={`Pratinjau PDF ${doc.fileName}`}
                  data-testid="document-preview-pdf"
                  className="h-[440px] w-full rounded-lg border border-[#DADCE0] bg-[#FFFFFF]"
                />
              ) : previewKind === "text" ? (
                loadingText ? (
                  <div className="flex h-[240px] items-center justify-center gap-2 rounded-lg border border-[#DADCE0] bg-[#FFFFFF] text-[13px] text-[#5F6368]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Memuat isi teks...</span>
                  </div>
                ) : fileError ? (
                  <div
                    role="alert"
                    className="rounded-lg bg-[#FCE8E6] p-3 text-[13px] text-[#B3261E]"
                  >
                    {fileError}
                  </div>
                ) : (
                  <pre
                    data-testid="document-preview-text"
                    className="max-h-[440px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#DADCE0] bg-[#FFFFFF] p-3 font-mono text-[12px] leading-5 text-[#1F1F1F]"
                  >
                    {textContent ?? ""}
                  </pre>
                )
              ) : (
                <div
                  data-testid="document-preview-unsupported"
                  className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#BDC1C6] bg-[#FFFFFF] p-5 text-center"
                >
                  <ShieldAlert
                    className="h-7 w-7 text-[#8A4F00]"
                    aria-hidden="true"
                  />
                  <p className="text-[14px] font-semibold text-[#1F1F1F]">
                    Pratinjau langsung tidak tersedia
                  </p>
                  <p className="max-w-xs text-[12px] leading-4 text-[#5F6368]">
                    Tipe file <strong>{doc.mimeType}</strong> tidak diizinkan
                    untuk dirender langsung demi keamanan. Format yang didukung:
                    gambar (JPG/PNG/WebP/GIF), PDF, teks biasa, dan CSV.
                  </p>
                </div>
              )}
              {fileError && previewKind === "image" && (
                <p role="alert" className="text-[12px] font-medium text-[#B3261E]">
                  {fileError}
                </p>
              )}
            </div>

            {/* Right pane: Extracted OCR fields + optional proposed Debit/Kredit lines */}
            <div className="flex min-w-0 flex-col gap-3">
              {ex ? (
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                      Hasil Ekstraksi Dokumen
                    </h3>
                    <StatusBadge
                      variant={ex.overallConfidence < 0.75 ? "warning" : "success"}
                    >
                      <span className="font-metric tabular-nums">
                        Akurasi {Math.round(ex.overallConfidence * 100)}%
                      </span>
                    </StatusBadge>
                  </div>

                  <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-2.5">
                      <dt className="text-[11px] font-medium text-[#5F6368]">
                        Pemasok / Vendor
                      </dt>
                      <dd className="mt-0.5 break-words text-[13px] font-semibold text-[#1F1F1F]">
                        {ex.vendor}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-2.5">
                      <dt className="text-[11px] font-medium text-[#5F6368]">
                        Tanggal Dokumen
                      </dt>
                      <dd className="font-metric mt-0.5 text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                        {formatDateId(ex.documentDate)}
                      </dd>
                    </div>
                    <div
                      className={`rounded-lg border p-2.5 ${
                        ex.lowConfidenceFields.includes("invoiceNumber")
                          ? "border-[#F9AB00] bg-[#FEF7E0]"
                          : "border-[#DADCE0] bg-[#F8F9FA]"
                      }`}
                    >
                      <dt className="text-[11px] font-medium text-[#5F6368]">
                        No. Nota / Faktur
                      </dt>
                      <dd className="font-metric mt-0.5 break-words text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                        {ex.invoiceNumber || "-"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[#34A853]/40 bg-[#E6F4EA] p-2.5">
                      <dt className="text-[11px] font-medium text-[#137333]">
                        Total Nominal
                      </dt>
                      <dd className="font-metric mt-0.5 text-[14px] font-semibold text-[#137333] tabular-nums">
                        {formatIdr(ex.totalAmount)}
                      </dd>
                    </div>
                  </dl>

                  {ex.lineItems.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-[#DADCE0]">
                      <table className="w-full text-left text-[12px]">
                        <thead className="border-b border-[#DADCE0] bg-[#F1F3F4] text-[#444746]">
                          <tr>
                            <th className="px-3 py-2 font-medium">Item</th>
                            <th className="px-3 py-2 text-right font-medium">
                              Qty
                            </th>
                            <th className="px-3 py-2 text-right font-medium">
                              Jumlah
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DADCE0]/70">
                          {ex.lineItems.map((item, idx) => (
                            <tr key={`${item.name}-${idx}`}>
                              <td className="px-3 py-2 text-[#1F1F1F]">
                                {item.name}
                              </td>
                              <td className="font-metric px-3 py-2 text-right text-[#444746] tabular-nums">
                                {item.quantity}
                              </td>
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
                    <div className="rounded-lg border border-[#0B57D0]/20 bg-[#E8F0FE] px-3 py-2 text-[12px] leading-4 text-[#0B57D0]">
                      <strong className="font-semibold">Indikasi Pajak:</strong>{" "}
                      {ex.taxHints.join(" • ")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4 text-[13px] leading-5 text-[#444746]">
                  Dokumen Sumber ini belum memiliki hasil ekstraksi OCR terstruktur.
                  Anda tetap dapat memeriksa isi file asli di panel sebelah.
                </div>
              )}

              {proposedJournal && (
                <div
                  data-testid="document-preview-journal-lines"
                  className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[13px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                      Usulan Debit / Kredit
                    </h3>
                    <StatusBadge variant="info">
                      {proposedJournal.entryNumber}
                    </StatusBadge>
                  </div>
                  <p className="text-[13px] text-[#1F1F1F]">
                    {proposedJournal.description}
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-[#DADCE0]">
                    <table className="w-full text-left text-[12px]">
                      <thead className="border-b border-[#DADCE0] bg-[#F1F3F4] text-[#444746]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Akun</th>
                          <th className="px-3 py-2 text-right font-medium">
                            Debit
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Kredit
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DADCE0]/70">
                        {proposedJournal.lines.map((line) => (
                          <tr key={line.id}>
                            <td className="px-3 py-2 text-[#1F1F1F]">
                              <span className="font-metric mr-1.5 text-[#5F6368] tabular-nums">
                                {line.accountCode}
                              </span>
                              {line.accountName}
                            </td>
                            <td className="font-metric px-3 py-2 text-right text-[#1F1F1F] tabular-nums">
                              {line.debit > 0 ? formatIdr(line.debit) : "-"}
                            </td>
                            <td className="font-metric px-3 py-2 text-right text-[#1F1F1F] tabular-nums">
                              {line.credit > 0 ? formatIdr(line.credit) : "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <footer className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-6 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] sm:w-auto lg:min-h-[42px]"
        >
          Tutup Pratinjau
        </button>
      </footer>
    </ResponsiveSheet>
  );
}
