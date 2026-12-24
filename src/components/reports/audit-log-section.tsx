"use client";

import { History, Lock } from "lucide-react";
import { ShimmerSkeleton } from "@/components/motion";
import { formatDateTimeId } from "@/lib/format";
import type { AuditLog } from "@/types/domain";

function StateDiffDetails({ log }: { log: AuditLog }) {
  return (
    <details className="group">
      <summary className="inline-flex min-h-[36px] cursor-pointer items-center text-[12px] font-medium text-[#0B57D0] hover:underline lg:min-h-0">
        Lihat State
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <pre className="max-h-40 overflow-auto rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-2.5 font-metric text-[11px] leading-4 text-[#1F1F1F]">
          {`BEFORE:\n${JSON.stringify(log.beforeState, null, 2)}`}
        </pre>
        <pre className="max-h-40 overflow-auto rounded-lg border border-[#DADCE0] bg-[#F8F9FA] p-2.5 font-metric text-[11px] leading-4 text-[#137333]">
          {`AFTER:\n${JSON.stringify(log.afterState, null, 2)}`}
        </pre>
      </div>
    </details>
  );
}

export function AuditLogSection({
  logs,
  loading,
  entityName,
}: {
  logs: AuditLog[];
  loading: boolean;
  entityName?: string;
}) {
  return (
    <section
      data-testid="audit-log-section"
      aria-labelledby="jejak-audit-title"
      className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
    >
      <div className="flex flex-col gap-3 border-b border-[#DADCE0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
        <div className="flex flex-col gap-1">
          <h2
            id="jejak-audit-title"
            className="flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#1F1F1F]"
          >
            <History
              className="h-4 w-4 shrink-0 text-[#0B57D0]"
              aria-hidden="true"
            />
            <span className="font-metric tabular-nums">
              Jejak Audit ({logs.length})
            </span>
          </h2>
          <p className="text-[13px] leading-[18px] text-[#444746]">
            Log kronologis permanen untuk setiap pengajuan dan keputusan Gerbang
            Persetujuan pada{" "}
            <strong className="font-semibold text-[#1F1F1F]">
              {entityName ?? "Entitas aktif"}
            </strong>
            .
          </p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[#DADCE0]/80 bg-[#F1F3F4] px-3 py-1 text-[12px] font-medium text-[#444746]">
          <Lock className="h-3.5 w-3.5 text-[#5F6368]" aria-hidden="true" />
          <span>Terkunci Permanen</span>
        </span>
      </div>

      {loading && logs.length === 0 ? (
        <div className="flex flex-col gap-3 p-6" role="status" aria-label="Memuat Jejak Audit...">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center gap-4">
              <ShimmerSkeleton className="h-4 w-28" />
              <ShimmerSkeleton className="h-4 w-32" />
              <ShimmerSkeleton className="h-4 flex-1" />
            </div>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="p-6 text-[13px] text-[#444746]">
          Belum ada catatan Jejak Audit untuk Entitas ini.
        </div>
      ) : (
        <>
          {/* Desktop Table (>= 1024px) */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DADCE0] bg-[#F1F3F4]">
                  <th
                    scope="col"
                    className="w-44 px-6 py-3 text-[12px] font-medium text-[#444746]"
                  >
                    Waktu
                  </th>
                  <th
                    scope="col"
                    className="w-44 px-4 py-3 text-[12px] font-medium text-[#444746]"
                  >
                    Aktor
                  </th>
                  <th
                    scope="col"
                    className="w-52 px-4 py-3 text-[12px] font-medium text-[#444746]"
                  >
                    Aksi
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-[12px] font-medium text-[#444746]"
                  >
                    Alasan / Rasional
                  </th>
                  <th
                    scope="col"
                    className="w-72 px-6 py-3 text-[12px] font-medium text-[#444746]"
                  >
                    Sebelum / Sesudah
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DADCE0]">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    data-testid="audit-log-row"
                    className="align-top transition-colors duration-150 ease-out hover:bg-[#F8F9FA]"
                  >
                    <td className="font-metric px-6 py-3.5 text-[12px] text-[#5F6368] tabular-nums whitespace-nowrap">
                      {formatDateTimeId(log.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-[13px] font-medium text-[#1F1F1F] whitespace-nowrap">
                      {log.actor}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="font-metric inline-flex items-center rounded-md border border-[#DADCE0] bg-[#F1F3F4] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1F1F]">
                        {log.action}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3.5 text-[13px] leading-[18px] text-[#444746] break-words">
                      {log.rationale || "-"}
                    </td>
                    <td className="px-6 py-3.5">
                      <StateDiffDetails log={log} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (< 1024px) */}
          <div className="divide-y divide-[#DADCE0] lg:hidden">
            {logs.map((log) => (
              <article
                key={log.id}
                data-testid="mobile-audit-log-row"
                className="flex flex-col gap-2 px-4 py-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#1F1F1F]">
                    {log.actor}
                  </span>
                  <span className="font-metric shrink-0 text-[12px] text-[#5F6368] tabular-nums">
                    {formatDateTimeId(log.createdAt)}
                  </span>
                </div>

                <span className="font-metric w-fit rounded-md border border-[#DADCE0] bg-[#F1F3F4] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1F1F]">
                  {log.action}
                </span>

                <p className="text-[13px] leading-[18px] text-[#444746] break-words">
                  {log.rationale || "-"}
                </p>

                <StateDiffDetails log={log} />
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
