"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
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

const SEVERITY_STYLES: Record<
  AnomalySeverity,
  { label: string; badge: string }
> = {
  KRITIS: {
    label: "Kritis",
    badge: "border-rose-300 bg-rose-50 text-rose-800",
  },
  PERINGATAN: {
    label: "Peringatan",
    badge: "border-amber-300 bg-amber-50 text-amber-800",
  },
  INFO: {
    label: "Info",
    badge: "border-sky-300 bg-sky-50 text-sky-800",
  },
};

const RECON_STATUS_STYLES: Record<
  ReconciliationStatus,
  { label: string; badge: string }
> = {
  MATCHED: {
    label: "Cocok",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  MISMATCHED: {
    label: "Selisih",
    badge: "border-rose-200 bg-rose-50 text-rose-800",
  },
  UNMATCHED: {
    label: "Belum Tercatat",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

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
          : "Gagal memuat data Rekonsiliasi & Anomali",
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
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat Rekonsiliasi &amp; Anomali...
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

  const handleUploadBankFile = async (e: React.FormEvent) => {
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
      showNotice(
        `Berhasil mengimpor ${data.mutations?.length ?? 0} baris Mutasi Bank dari ${file.name}.`,
      );
      await fetchData();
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
      await fetchData();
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
      await fetchData();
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
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Kontrol &amp; Pencocokan
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Rekonsiliasi Bank &amp; Deteksi Anomali
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Entitas aktif:{" "}
            <strong className="text-slate-900">{context.entity.name}</strong> •
            Periode:{" "}
            <strong>{context.periods[0]?.label ?? "-"}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunReconciliation}
            disabled={runningRecon}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {runningRecon ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Jalankan Rekonsiliasi Bank
          </button>
          <button
            type="button"
            onClick={handleDetectAnomalies}
            disabled={runningDetect}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {runningDetect ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            Pindai 5 Kelas Anomali
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Mutasi Bank
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {mutations.length}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="text-xs font-medium text-emerald-800">
            Cocok (Matched)
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-900">
            {matchedCount}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
          <div className="text-xs font-medium text-rose-800">
            Selisih Nominal
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-900">
            {mismatchedCount}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="text-xs font-medium text-amber-800">
            Belum Tercatat
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-900">
            {unmatchedCount}
          </div>
        </div>
      </div>

      {/* Upload Mutasi Bank CSV/XLSX */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Impor Mutasi Bank (CSV / XLSX — BCA, Mandiri, BRI)
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Pemetaan kolom otomatis berbantuan AI untuk format mutasi bank
              Indonesia yang beragam.
            </p>
          </div>
          <form
            onSubmit={handleUploadBankFile}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx"
              aria-label="Pilih file Mutasi Bank CSV atau XLSX"
              className="max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            />
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Impor Mutasi
            </button>
          </form>
        </div>
      </section>

      {/* Bank Mutations Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Landmark className="h-4 w-4 text-emerald-700" />
            Hasil Rekonsiliasi Bank ({mutations.length})
          </div>
          {loading && (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          )}
        </div>

        {mutations.length === 0 ? (
          <div className="p-6 text-sm text-slate-600">
            Belum ada Mutasi Bank untuk Entitas ini. Unggah CSV/XLSX di atas
            atau muat Sample Kit di halaman{" "}
            <Link
              href="/dokumen-agen"
              className="font-semibold text-emerald-700 hover:underline"
            >
              Dokumen &amp; Agen
            </Link>
            .
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Tanggal</th>
                  <th className="px-4 py-3 font-medium">Keterangan Mutasi</th>
                  <th className="px-4 py-3 font-medium">Arah</th>
                  <th className="px-4 py-3 text-right font-medium">Nominal</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Catatan Pencocokan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mutations.map((m) => {
                  const st = RECON_STATUS_STYLES[m.reconciliationStatus];
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        <div>{formatDateId(m.mutationDate)}</div>
                        <div className="text-[11px] text-slate-400">
                          {m.bankName}
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3 font-medium text-slate-900">
                        {m.description}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            m.direction === "CR"
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {m.direction === "CR" ? "CR (Masuk)" : "DB (Keluar)"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                        {formatIdr(m.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badge}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {m.reconciliationNote || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5-Class Anomalies List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Daftar Anomali Terdeteksi ({anomalies.length})
          </div>
          <Link
            href="/gerbang-persetujuan"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Gerbang Persetujuan ({context.pendingApprovalCount} menunggu) →
          </Link>
        </div>

        {anomalies.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            Tidak ada Anomali terbuka. Klik <strong>Pindai 5 Kelas Anomali</strong>{" "}
            untuk memeriksa duplikat, selisih mutasi bank, keseimbangan jurnal,
            transaksi tidak wajar, dan risiko klasifikasi akun/pajak.
          </div>
        ) : (
          <div className="space-y-3">
            {anomalies.map((anom) => {
              const sev = SEVERITY_STYLES[anom.severity];
              const isProposed = anom.status === "CORRECTION_PROPOSED";
              return (
                <article
                  key={anom.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${sev.badge}`}
                        >
                          {sev.label}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {ANOMALY_CLASS_LABELS[anom.anomalyClass]}
                        </span>
                        {isProposed && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            Diajukan ke Gerbang Persetujuan
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {anom.title}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {anom.description}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {isProposed ? (
                        <Link
                          href="/gerbang-persetujuan"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          Tinjau di Gerbang Persetujuan →
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={proposingId === anom.id}
                          onClick={() => handleProposeCorrection(anom.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {proposingId === anom.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wrench className="h-3.5 w-3.5" />
                          )}
                          Ajukan Jurnal Koreksi
                        </button>
                      )}
                    </div>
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
