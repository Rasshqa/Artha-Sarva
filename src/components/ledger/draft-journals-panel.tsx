"use client";

import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { formatDateId, formatIdr } from "@/lib/format";
import type { JournalEntry, JournalEntryStatus } from "@/types/domain";

interface DraftJournalsPanelProps {
  entries: JournalEntry[];
  isPeriodOpen: boolean;
  submitting: boolean;
  onCreateNew: () => void;
  onEditDraft: (draft: JournalEntry) => void;
  onDeleteDraft: (journalId: string) => void;
  onSubmitApproval: (journalId: string) => void;
  className?: string;
}

function getDraftBadge(status: JournalEntryStatus): {
  label: string;
  variant: StatusBadgeVariant;
} {
  if (status === "PENDING_APPROVAL") {
    return { label: "Menunggu Gerbang Persetujuan", variant: "warning" };
  }
  if (status === "REJECTED") {
    return { label: "Ditolak", variant: "error" };
  }
  return { label: "Draf Jurnal", variant: "neutral" };
}

export function DraftJournalsPanel({
  entries,
  isPeriodOpen,
  submitting,
  onCreateNew,
  onEditDraft,
  onDeleteDraft,
  onSubmitApproval,
  className = "",
}: DraftJournalsPanelProps) {
  return (
    <section
      data-testid="draft-journals-section"
      aria-labelledby="draf-jurnal-heading"
      className={`flex flex-col gap-4 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="draf-jurnal-heading"
          className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
        >
          Draf Jurnal &amp; Pengajuan ({entries.length})
        </h2>
        <span className="text-[12px] text-[#5F6368]">
          Draf dapat diubah atau dihapus sebelum diajukan ke Gerbang Persetujuan.
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-6">
          <p className="text-[14px] text-[#444746]">
            Belum ada Draf Jurnal pada periode aktif. Susun entri berpasangan
            (Debit = Kredit) lalu ajukan ke Gerbang Persetujuan untuk diposting.
          </p>
          {isPeriodOpen && (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] lg:min-h-[40px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Buat Draf Jurnal</span>
            </button>
          )}
        </div>
      ) : (
        entries.map((entry) => {
          const badge = getDraftBadge(entry.status);
          return (
            <article
              key={entry.id}
              data-testid="draft-journal-card"
              className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
            >
              <div className="flex flex-col justify-between gap-3 border-b border-[#DADCE0] bg-[#F8F9FA]/80 p-4 lg:flex-row lg:items-center lg:px-6">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-metric text-[12px] font-semibold text-[#1F1F1F] tabular-nums">
                      {entry.entryNumber}
                    </span>
                    <StatusBadge variant={badge.variant} dot>
                      {badge.label}
                    </StatusBadge>
                  </div>
                  <h3 className="text-[15px] font-semibold leading-5 text-[#1F1F1F]">
                    {entry.description}
                  </h3>
                  <p className="font-metric text-[12px] text-[#5F6368] tabular-nums">
                    Tanggal: {formatDateId(entry.entryDate)} &bull; Total:{" "}
                    {formatIdr(entry.totalDebit)}
                  </p>
                  {entry.rationale && (
                    <p className="text-[12px] text-[#444746]">
                      Dasar pencatatan: {entry.rationale}
                    </p>
                  )}
                </div>

                {entry.status === "DRAFT" && isPeriodOpen && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      <button
                        type="button"
                        onClick={() => onEditDraft(entry)}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[38px]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ubah</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => onDeleteDraft(entry.id)}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#C5221F]/40 bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#C5221F] transition-colors duration-150 ease-out hover:bg-[#FCE8E6] disabled:opacity-60 lg:min-h-[38px]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => onSubmitApproval(entry.id)}
                      data-testid="submit-draft-approval-button"
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-5 text-[13px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[38px]"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ajukan ke Gerbang Persetujuan</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Desktop Lines Table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="h-10 border-b border-[#DADCE0] bg-[#F1F3F4]">
                      <th
                        scope="col"
                        className="py-2 pr-4 pl-6 text-[12px] font-medium text-[#444746]"
                      >
                        Akun
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-2 text-[12px] font-medium text-[#444746]"
                      >
                        Memo
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-2 text-right text-[12px] font-medium text-[#444746]"
                      >
                        Debit (Rp)
                      </th>
                      <th
                        scope="col"
                        className="py-2 pr-6 pl-4 text-right text-[12px] font-medium text-[#444746]"
                      >
                        Kredit (Rp)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DADCE0]">
                    {entry.lines.map((line) => (
                      <tr key={line.id} className="h-11">
                        <td className="py-2.5 pr-4 pl-6 text-[13px] font-medium text-[#1F1F1F]">
                          <span className="font-metric mr-2 text-[#5F6368] tabular-nums">
                            {line.accountCode}
                          </span>
                          {line.accountName}
                        </td>
                        <td className="px-4 py-2.5 text-[13px] text-[#444746]">
                          {line.memo || "-"}
                        </td>
                        <td className="font-metric px-4 py-2.5 text-right text-[13px] font-medium text-[#1F1F1F] tabular-nums">
                          {line.debit > 0 ? formatIdr(line.debit) : "-"}
                        </td>
                        <td className="font-metric py-2.5 pr-6 pl-4 text-right text-[13px] font-medium text-[#1F1F1F] tabular-nums">
                          {line.credit > 0 ? formatIdr(line.credit) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Lines */}
              <div className="divide-y divide-[#DADCE0] lg:hidden">
                {entry.lines.map((line) => {
                  const isDebit = line.debit > 0;
                  const amount = isDebit ? line.debit : line.credit;
                  return (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[13px] font-medium text-[#1F1F1F]">
                          <span className="font-metric mr-1 text-[#5F6368] tabular-nums">
                            {line.accountCode}
                          </span>
                          {line.accountName}
                        </span>
                        <span className="text-[12px] text-[#5F6368]">
                          {isDebit ? "Debit" : "Kredit"}
                          {line.memo ? ` • ${line.memo}` : ""}
                        </span>
                      </div>
                      <span className="font-metric shrink-0 text-[14px] font-medium text-[#1F1F1F] tabular-nums">
                        {formatIdr(amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })
      )}
    </section>
  );
}
