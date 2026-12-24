"use client";

import { useCallback, useEffect, useState } from "react";
import { FileBarChart2, History, Scale } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import { formatDateTimeId } from "@/lib/format";
import type { AuditLog } from "@/types/domain";

export default function LaporanPajakPage() {
  const { context, activeEntityId } = useEntityWorkspace();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const fetchAuditLogs = useCallback(async () => {
    if (!activeEntityId) return;
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/audit-logs?limit=100`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const data = await res.json();
        setLogs((data.logs as AuditLog[]) ?? []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchAuditLogs();
  }, [fetchAuditLogs]);

  const entity = context?.entity;
  const isPkp = entity?.taxStatus === "PKP";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Pelaporan SAK EMKM &amp; Kepatuhan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Laporan &amp; Pajak + Jejak Audit
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Entitas aktif:{" "}
          <strong className="text-slate-900">{entity?.name}</strong> &bull;
          Periode Akuntansi:{" "}
          <strong className="text-slate-900">
            {context?.periods[0]?.label ?? "-"}
          </strong>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileBarChart2 className="h-4 w-4 text-emerald-700" />
            Laporan Keuangan (SAK EMKM)
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Laporan Laba Rugi dan Laporan Posisi Keuangan (Neraca) dihitung
            secara deterministik dari Buku Besar (Jurnal Terposting).
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Scale className="h-4 w-4 text-emerald-700" />
            Ringkasan Pajak ({isPkp ? "PKP" : "Non-PKP"})
          </div>
          <p
            className="mt-2 text-sm text-slate-600"
            data-testid="tax-regime-summary"
          >
            {isPkp
              ? "Rezim PKP: Ringkasan PPN Masukan & PPN Keluaran berdasarkan UU HPP dan PMK PPN."
              : "Rezim Non-PKP: Perhitungan PPh Final UMKM 0,5% berdasarkan PP 55/2022."}
          </p>
        </section>
      </div>

      {/* Immutable Jejak Audit */}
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

        {loadingLogs ? (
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
