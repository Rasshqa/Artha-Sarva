"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { AgentPanel } from "@/components/agent-panel";
import { useEntityWorkspace } from "@/components/entity-context";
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

function ConfidenceBadge({
  label,
  score,
}: {
  label: string;
  score: number;
}) {
  const pct = Math.round(score * 100);
  const isLow = score < 0.75;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        isLow
          ? "border-amber-300 bg-amber-50 text-amber-800"
          : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {isLow && <AlertTriangle className="h-3 w-3" />}
      {label}: {pct}%
    </span>
  );
}

export default function DokumenAgenPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchDocuments = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/documents`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat Dokumen Sumber");
      }
      setDocuments((data.documents as SourceDocument[]) ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat Dokumen Sumber",
      );
    } finally {
      setLoading(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  if (!context) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat ruang kerja Dokumen Sumber...
      </div>
    );
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setErrorMsg("Pilih file nota, faktur, bukti transfer, atau CSV/XLSX terlebih dahulu.");
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (selectedType) formData.append("documentType", selectedType);

      const lower = file.name.toLowerCase();
      const isBankFile =
        selectedType === "BANK_STATEMENT" ||
        lower.endsWith(".csv") ||
        lower.endsWith(".xlsx");

      const endpoint = isBankFile
        ? `/api/entities/${activeEntityId}/bank-mutations`
        : `/api/entities/${activeEntityId}/documents`;

      const res = await fetch(endpoint, { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengunggah Dokumen Sumber");
      }

      if (fileInputRef.current) fileInputRef.current.value = "";
      setSelectedType("");
      showNotice(
        isBankFile
          ? `Mutasi Bank berhasil diimpor (${data.mutations?.length ?? 0} baris). Cek halaman Rekonsiliasi & Anomali.`
          : `Dokumen Sumber "${file.name}" berhasil diunggah dan diekstrak.`,
      );
      await fetchDocuments();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengunggah file");
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSampleKit = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/sample-kit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat Synthetic Sample Kit");
      }
      showNotice(
        `Sample Kit dimuat: ${data.documents?.length ?? 0} Dokumen Sumber, ${data.importedMutationCount ?? 0} Mutasi Bank BCA, dan ${data.anomalies?.length ?? 0} Anomali terdeteksi.`,
      );
      await Promise.all([fetchDocuments(), refreshContext()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat Sample Kit",
      );
    } finally {
      setLoadingSample(false);
    }
  };

  const handleDraftJournal = async (
    docId: string,
    submitForApproval: boolean,
  ) => {
    setBusyDocId(docId);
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
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat Draf Jurnal");
      }
      showNotice(
        submitForApproval
          ? `Draf Jurnal ${data.journal?.entryNumber ?? ""} dibuat dan diajukan ke Gerbang Persetujuan.`
          : `Draf Jurnal ${data.journal?.entryNumber ?? ""} berhasil dibuat di Jurnal & Buku Besar.`,
      );
      await refreshContext();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat Draf Jurnal",
      );
    } finally {
      setBusyDocId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Dokumen &amp; Agen Pembukuan
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Dokumen Sumber &amp; Agen Pembukuan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Entitas aktif:{" "}
            <strong className="text-slate-900">{context.entity.name}</strong> (
            {context.entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"})
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSampleKit}
          disabled={loadingSample}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
        >
          {loadingSample ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Muat Sampel Nota &amp; Mutasi BCA
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      <AgentPanel
        entityId={activeEntityId}
        entityName={context.entity.name}
        onRunFinished={async () => {
          await Promise.all([fetchDocuments(), refreshContext()]);
        }}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileUp className="h-4 w-4 text-emerald-700" />
            Unggah Dokumen Sumber
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Unggah foto nota, faktur PDF, bukti transfer WhatsApp (PNG/JPG/PDF),
            atau file Mutasi Bank (CSV/XLSX).
          </p>

          <form onSubmit={handleUpload} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="doc-file"
                  className="block text-xs font-medium text-slate-700"
                >
                  Pilih File Dokumen Sumber
                </label>
                <input
                  id="doc-file"
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.csv,.xlsx"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-emerald-800 hover:file:bg-emerald-100"
                />
              </div>

              <div>
                <label
                  htmlFor="doc-type"
                  className="block text-xs font-medium text-slate-700"
                >
                  Jenis Dokumen (Opsional)
                </label>
                <select
                  id="doc-type"
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="">Deteksi Otomatis</option>
                  <option value="RECEIPT">Nota Belanja</option>
                  <option value="INVOICE">Faktur Pemasok</option>
                  <option value="TRANSFER_PROOF">Bukti Transfer WA</option>
                  <option value="BANK_STATEMENT">Mutasi Bank (CSV/XLSX)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileUp className="h-3.5 w-3.5" />
                )}
                Unggah &amp; Ekstrak Otomatis
              </button>

              <Link
                href="/rekonsiliasi-anomali"
                className="text-xs font-medium text-emerald-700 underline-offset-2 hover:underline"
              >
                Lihat Rekonsiliasi Bank &amp; Anomali →
              </Link>
              <Link
                href="/gerbang-persetujuan"
                className="text-xs font-medium text-slate-600 underline-offset-2 hover:underline"
              >
                Buka Gerbang Persetujuan ({context.pendingApprovalCount}) →
              </Link>
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-700" />
            Prinsip Kendali Manusia (HITL)
          </div>
          <ul className="mt-2.5 space-y-2 text-xs text-slate-600">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              <span>
                Ekstraksi menandai bidang dengan keyakinan{" "}
                <strong>&lt; 75%</strong> agar akuntan mudah memeriksa.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              <span>
                <strong>Draf Jurnal</strong> yang dibuat agen tidak pernah
                langsung mengubah <strong>Buku Besar</strong> tanpa persetujuan
                di <strong>Gerbang Persetujuan</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
              <span>
                Sample Kit 100% sintetis memuat nota duplikat &amp; selisih
                mutasi BCA untuk uji coba cepat.
              </span>
            </li>
          </ul>
        </section>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Daftar Dokumen Sumber ({documents.length})
          </h2>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memuat...
            </span>
          )}
        </div>

        {documents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            Belum ada Dokumen Sumber untuk <strong>{context.entity.name}</strong>.
            Unggah nota/faktur di atas atau klik{" "}
            <strong>Muat Sampel Nota &amp; Mutasi BCA</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => {
              const ex = doc.extractedData;
              const isBank = doc.documentType === "BANK_STATEMENT";
              return (
                <article
                  key={doc.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isBank ? (
                          <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                        ) : (
                          <FileText className="h-4 w-4 text-emerald-700" />
                        )}
                        <h3 className="text-sm font-semibold text-slate-900">
                          {doc.fileName}
                        </h3>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {DOC_TYPE_LABELS[doc.documentType]}
                        </span>
                        {doc.isSyntheticSample && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            Sampel Sintetis
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                          {doc.storageBackend}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        Diunggah {formatDateTimeId(doc.createdAt)} oleh{" "}
                        {doc.createdBy} • Status: <strong>{doc.status}</strong>
                      </p>
                    </div>

                    {!isBank && ex && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyDocId === doc.id}
                          onClick={() => handleDraftJournal(doc.id, false)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                        >
                          Buat Draf Jurnal
                        </button>
                        <button
                          type="button"
                          disabled={busyDocId === doc.id}
                          onClick={() => handleDraftJournal(doc.id, true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          {busyDocId === doc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Ajukan ke Gerbang Persetujuan
                        </button>
                      </div>
                    )}
                  </div>

                  {!isBank && ex && (
                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                      <div className="grid gap-3 sm:grid-cols-4">
                        <div className="rounded-lg bg-slate-50 p-3">
                          <div className="text-[11px] font-medium text-slate-500">
                            Pemasok / Vendor
                          </div>
                          <div className="mt-0.5 text-sm font-semibold text-slate-900">
                            {ex.vendor}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-3">
                          <div className="text-[11px] font-medium text-slate-500">
                            Tanggal Dokumen
                          </div>
                          <div className="mt-0.5 text-sm font-semibold text-slate-900">
                            {formatDateId(ex.documentDate)}
                          </div>
                        </div>
                        <div
                          className={`rounded-lg p-3 ${
                            ex.lowConfidenceFields.includes("invoiceNumber")
                              ? "border border-amber-300 bg-amber-50/70"
                              : "bg-slate-50"
                          }`}
                        >
                          <div className="text-[11px] font-medium text-slate-500">
                            No. Nota / Faktur
                          </div>
                          <div className="mt-0.5 text-sm font-semibold text-slate-900">
                            {ex.invoiceNumber || "-"}
                          </div>
                        </div>
                        <div className="rounded-lg bg-emerald-50/70 p-3">
                          <div className="text-[11px] font-medium text-emerald-800">
                            Total Nominal
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-emerald-900">
                            {formatIdr(ex.totalAmount)}
                          </div>
                          {ex.taxAmount > 0 && (
                            <div className="text-[11px] text-emerald-700">
                              Termasuk PPN {formatIdr(ex.taxAmount)}
                            </div>
                          )}
                        </div>
                      </div>

                      {ex.lineItems.length > 0 && (
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="px-3 py-2 font-medium">
                                  Rincian Item
                                </th>
                                <th className="px-3 py-2 text-right font-medium">
                                  Qty
                                </th>
                                <th className="px-3 py-2 text-right font-medium">
                                  Jumlah
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {ex.lineItems.map((item, idx) => (
                                <tr key={`${item.name}-${item.amount}-${idx}`}>
                                  <td className="px-3 py-2 text-slate-800">
                                    {item.name}
                                  </td>
                                  <td className="px-3 py-2 text-right text-slate-600">
                                    {item.quantity}
                                  </td>
                                  <td className="px-3 py-2 text-right font-medium text-slate-900">
                                    {formatIdr(item.amount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {ex.taxHints.length > 0 && (
                        <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
                          <strong>Indikasi Pajak:</strong>{" "}
                          {ex.taxHints.join(" • ")}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Skor Keyakinan ({Math.round(ex.overallConfidence * 100)}%):
                        </span>
                        {Object.entries(ex.fieldConfidences).map(
                          ([field, score]) => (
                            <ConfidenceBadge
                              key={field}
                              label={FIELD_LABELS[field] ?? field}
                              score={score}
                            />
                          ),
                        )}
                      </div>

                      {ex.notes && (
                        <p className="text-xs text-slate-600">{ex.notes}</p>
                      )}
                    </div>
                  )}

                  {isBank && (
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <span>
                        File Mutasi Bank telah diproses ke tabel{" "}
                        <strong>Mutasi Bank</strong>.
                      </span>
                      <Link
                        href="/rekonsiliasi-anomali"
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        Buka Rekonsiliasi Bank →
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
