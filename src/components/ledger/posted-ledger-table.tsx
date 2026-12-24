"use client";

import { Lock, RotateCcw, Search, X } from "lucide-react";
import { ShimmerSkeleton } from "@/components/motion";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateId, formatIdr } from "@/lib/format";
import type { JournalEntry } from "@/types/domain";

interface PostedLedgerTableProps {
  entries: JournalEntry[];
  loading: boolean;
  isPeriodOpen: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenCorrection: (entry: JournalEntry) => void;
  className?: string;
}

export function PostedLedgerTable({
  entries,
  loading,
  isPeriodOpen,
  searchQuery,
  onSearchChange,
  onOpenCorrection,
  className = "",
}: PostedLedgerTableProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredEntries = normalizedQuery
    ? entries.filter((entry) => {
        if (
          entry.entryNumber.toLowerCase().includes(normalizedQuery) ||
          entry.description.toLowerCase().includes(normalizedQuery) ||
          entry.entryDate.toLowerCase().includes(normalizedQuery) ||
          formatDateId(entry.entryDate).toLowerCase().includes(normalizedQuery) ||
          entry.rationale.toLowerCase().includes(normalizedQuery)
        ) {
          return true;
        }
        return entry.lines.some(
          (line) =>
            line.accountCode.toLowerCase().includes(normalizedQuery) ||
            line.accountName.toLowerCase().includes(normalizedQuery) ||
            line.memo.toLowerCase().includes(normalizedQuery),
        );
      })
    : entries;

  return (
    <section
      data-testid="posted-ledger-section"
      aria-labelledby="jurnal-terposting-heading"
      className={`flex flex-col gap-3 ${className}`.trim()}
    >
      <div className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-[#DADCE0] p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="jurnal-terposting-heading"
              className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              Jurnal Terposting ({filteredEntries.length})
            </h2>
            <StatusBadge
              variant="info"
              icon={<Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            >
              Catatan terkunci (hanya dapat diperbaiki lewat Jurnal Koreksi)
            </StatusBadge>
          </div>

          <div className="relative w-full shrink-0 lg:w-72">
            <label htmlFor="ledger-search-input" className="sr-only">
              Cari jurnal terposting
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5F6368]"
              aria-hidden="true"
            />
            <input
              id="ledger-search-input"
              data-testid="ledger-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari keterangan atau akun..."
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] pr-9 pl-9 text-[13px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[40px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Hapus pencarian jurnal"
                className="absolute top-1/2 right-2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Loading / Empty states */}
        {loading ? (
          <div className="flex flex-col gap-3 p-6" role="status" aria-label="Memuat Jurnal Terposting...">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 border-b border-[#DADCE0] pb-3 last:border-b-0 last:pb-0">
                <ShimmerSkeleton className="h-4 w-28" />
                <ShimmerSkeleton className="h-4 flex-1" />
                <ShimmerSkeleton className="h-4 w-24" />
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="p-6 text-[14px] text-[#444746]">
            Belum ada Jurnal Terposting pada Entitas ini. Buat Draf Jurnal dan
            setujui melalui Gerbang Persetujuan.
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="flex flex-col items-start gap-2 p-6 text-[14px] text-[#444746]">
            <p>
              Tidak ditemukan Jurnal Terposting yang cocok dengan kata kunci{" "}
              <strong className="font-semibold text-[#1F1F1F]">
                &ldquo;{searchQuery}&rdquo;
              </strong>
              .
            </p>
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="inline-flex min-h-[40px] items-center rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#1F1F1F] hover:bg-[#F1F3F4]"
            >
              Reset Pencarian
            </button>
          </div>
        ) : (
          /* Desktop Unified Google Sheets Table */
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="h-12 border-b border-[#DADCE0] bg-[#F1F3F4]">
                  <th
                    scope="col"
                    className="whitespace-nowrap py-2.5 pr-4 pl-6 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Tanggal
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Keterangan &amp; Akun
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-2.5 text-right text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Debit (Rp)
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-2.5 text-right text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Kredit (Rp)
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-2.5 text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap py-2.5 pr-6 pl-4 text-right text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]"
                  >
                    Aksi
                  </th>
                </tr>
              </thead>
              {filteredEntries.map((entry) => (
                <tbody
                  key={entry.id}
                  data-testid="posted-journal-card"
                  className="border-b border-[#DADCE0] transition-colors duration-150 ease-out last:border-b-0 hover:bg-[#F8F9FA]/75"
                >
                  <tr>
                    <td
                      rowSpan={entry.lines.length + 1}
                      className="font-metric whitespace-nowrap pt-4 pr-4 pb-3 pl-6 align-top text-[13px] text-[#444746] tabular-nums"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span>{formatDateId(entry.entryDate)}</span>
                        <span className="text-[12px] text-[#5F6368]">
                          {entry.entryNumber}
                        </span>
                      </div>
                    </td>
                    <td colSpan={3} className="px-4 pt-4 pb-1.5 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold leading-5 text-[#1F1F1F]">
                          {entry.description}
                        </span>
                        {entry.reversesEntryNumber && (
                          <StatusBadge variant="info">
                            Koreksi atas {entry.reversesEntryNumber}
                          </StatusBadge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[12px] text-[#5F6368]">
                        Diposting oleh: {entry.postedBy ?? "Sistem"}
                      </p>
                    </td>
                    <td
                      rowSpan={entry.lines.length + 1}
                      className="whitespace-nowrap px-4 pt-4 pb-3 align-top"
                    >
                      <StatusBadge variant="success" dot>
                        Terposting
                      </StatusBadge>
                    </td>
                    <td
                      rowSpan={entry.lines.length + 1}
                      className="whitespace-nowrap pt-3.5 pr-6 pb-3 pl-4 text-right align-top"
                    >
                      {isPeriodOpen ? (
                        <button
                          type="button"
                          onClick={() => onOpenCorrection(entry)}
                          className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5 text-[#0B57D0]"
                            aria-hidden="true"
                          />
                          <span>Jurnal Koreksi</span>
                        </button>
                      ) : (
                        <span className="text-[12px] font-medium text-[#5F6368]">
                          Terkunci
                        </span>
                      )}
                    </td>
                  </tr>
                  {entry.lines.map((line, lineIdx) => {
                    const isCredit = line.credit > 0 && line.debit === 0;
                    const isLastLine = lineIdx === entry.lines.length - 1;
                    return (
                      <tr key={line.id}>
                        <td
                          className={`px-4 py-1 align-top text-[13px] leading-[18px] text-[#444746] ${
                            isLastLine ? "pb-4" : ""
                          }`}
                        >
                          <div
                            className={`flex flex-col ${isCredit ? "pl-5" : ""}`}
                          >
                            <span>
                              <span className="font-metric mr-1.5 text-[#5F6368] tabular-nums">
                                {line.accountCode}
                              </span>
                              <span className="text-[#1F1F1F]">
                                {line.accountName}
                              </span>
                            </span>
                            {line.memo && (
                              <span className="text-[12px] text-[#5F6368]">
                                {line.memo}
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className={`font-metric whitespace-nowrap px-4 py-1 text-right align-top text-[13px] tabular-nums ${
                            line.debit > 0
                              ? "font-medium text-[#1F1F1F]"
                              : "text-[#5F6368]"
                          } ${isLastLine ? "pb-4" : ""}`}
                        >
                          {line.debit > 0 ? formatIdr(line.debit) : "-"}
                        </td>
                        <td
                          className={`font-metric whitespace-nowrap px-4 py-1 text-right align-top text-[13px] tabular-nums ${
                            line.credit > 0
                              ? "font-medium text-[#1F1F1F]"
                              : "text-[#5F6368]"
                          } ${isLastLine ? "pb-4" : ""}`}
                        >
                          {line.credit > 0 ? formatIdr(line.credit) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </div>

      {/* Mobile Stacked Airy Ledger Cards (< 1024px) */}
      {!loading && filteredEntries.length > 0 && (
        <div className="flex flex-col gap-3 lg:hidden">
          {filteredEntries.map((entry) => (
            <article
              key={entry.id}
              data-testid="mobile-posted-journal-card"
              className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#DADCE0] px-4 py-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-metric text-[12px] font-medium text-[#5F6368] tabular-nums">
                    {formatDateId(entry.entryDate)} &bull; {entry.entryNumber}
                  </span>
                  <h3 className="text-[14px] font-semibold leading-5 text-[#1F1F1F]">
                    {entry.description}
                  </h3>
                  {entry.reversesEntryNumber && (
                    <div className="pt-1">
                      <StatusBadge variant="info">
                        Koreksi atas {entry.reversesEntryNumber}
                      </StatusBadge>
                    </div>
                  )}
                </div>
                <StatusBadge variant="success" dot className="shrink-0">
                  Terposting
                </StatusBadge>
              </div>

              <div className="divide-y divide-[#DADCE0]">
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

              {isPeriodOpen && (
                <div className="flex justify-end border-t border-[#DADCE0] bg-[#F8F9FA] px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenCorrection(entry)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
                  >
                    <RotateCcw
                      className="h-4 w-4 text-[#0B57D0]"
                      aria-hidden="true"
                    />
                    <span>Jurnal Koreksi</span>
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
