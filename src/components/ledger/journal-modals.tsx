"use client";

import type { FormEvent } from "react";
import { CheckCircle2, ChevronDown, Lock, Plus, Trash2 } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatIdr } from "@/lib/format";
import type {
  AccountingPeriod,
  ChartOfAccount,
  JournalEntry,
} from "@/types/domain";

export interface LineDraftRow {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

export function emptyLines(
  firstAccountId: string,
  secondAccountId: string,
): LineDraftRow[] {
  return [
    { accountId: firstAccountId, debit: "", credit: "", memo: "" },
    { accountId: secondAccountId, debit: "", credit: "", memo: "" },
  ];
}

function computeBalance(rows: LineDraftRow[]) {
  const totalDebit = rows.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = rows.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const isBalanced =
    totalDebit > 0 &&
    Math.round(totalDebit * 100) === Math.round(totalCredit * 100);
  return { totalDebit, totalCredit, isBalanced };
}

interface JournalLinesEditorProps {
  lines: LineDraftRow[];
  accounts: ChartOfAccount[];
  allowRemove: boolean;
  onChangeLine: (idx: number, patch: Partial<LineDraftRow>) => void;
  onRemoveLine?: (idx: number) => void;
  keyPrefix: string;
}

function JournalLinesEditor({
  lines,
  accounts,
  allowRemove,
  onChangeLine,
  onRemoveLine,
  keyPrefix,
}: JournalLinesEditorProps) {
  return (
    <div className="flex flex-col gap-2.5 lg:gap-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-[#DADCE0]">
      <div className="hidden bg-[#F1F3F4] px-3 py-2.5 text-[12px] font-medium text-[#444746] lg:grid lg:grid-cols-[2.2fr_1fr_1fr_1.3fr_36px] lg:gap-3">
        <span>Akun (Daftar Akun)</span>
        <span className="text-right">Debit (Rp)</span>
        <span className="text-right">Kredit (Rp)</span>
        <span className="pl-2">Memo</span>
        <span className="sr-only">Hapus</span>
      </div>

      {lines.map((row, idx) => (
        <div
          key={`${keyPrefix}-${idx}`}
          className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3 lg:grid-cols-[2.2fr_1fr_1fr_1.3fr_36px] lg:items-center lg:gap-3 lg:rounded-none lg:border-0 lg:border-t lg:bg-[#FFFFFF] lg:px-3 lg:py-2"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <label
              htmlFor={`${keyPrefix}-acc-${idx}`}
              className="text-[12px] font-medium text-[#444746] lg:sr-only"
            >
              Akun Baris {idx + 1}
            </label>
            <div className="relative flex items-center">
              <select
                id={`${keyPrefix}-acc-${idx}`}
                value={row.accountId}
                onChange={(e) => onChangeLine(idx, { accountId: e.target.value })}
                className="w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] py-[13px] pr-8 pl-2.5 text-[13px] leading-5 text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:py-[9px] lg:text-[12px] lg:leading-[18px]"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.code} - {acc.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 lg:contents">
            <div className="flex min-w-0 flex-col gap-1">
              <label
                htmlFor={`${keyPrefix}-debit-${idx}`}
                className="text-[12px] font-medium text-[#444746] lg:sr-only"
              >
                Debit (Rp)
              </label>
              <input
                id={`${keyPrefix}-debit-${idx}`}
                type="number"
                min="0"
                step="1"
                value={row.debit}
                onChange={(e) =>
                  onChangeLine(idx, {
                    debit: e.target.value,
                    credit: e.target.value ? "" : row.credit,
                  })
                }
                placeholder="0"
                className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-2.5 text-right text-[13px] text-[#1F1F1F] tabular-nums placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[38px] lg:text-[12px]"
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <label
                htmlFor={`${keyPrefix}-credit-${idx}`}
                className="text-[12px] font-medium text-[#444746] lg:sr-only"
              >
                Kredit (Rp)
              </label>
              <input
                id={`${keyPrefix}-credit-${idx}`}
                type="number"
                min="0"
                step="1"
                value={row.credit}
                onChange={(e) =>
                  onChangeLine(idx, {
                    credit: e.target.value,
                    debit: e.target.value ? "" : row.debit,
                  })
                }
                placeholder="0"
                className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-2.5 text-right text-[13px] text-[#1F1F1F] tabular-nums placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[38px] lg:text-[12px]"
              />
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2 lg:contents">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label
                htmlFor={`${keyPrefix}-memo-${idx}`}
                className="text-[12px] font-medium text-[#444746] lg:sr-only"
              >
                Memo Baris {idx + 1}
              </label>
              <input
                id={`${keyPrefix}-memo-${idx}`}
                type="text"
                value={row.memo}
                onChange={(e) => onChangeLine(idx, { memo: e.target.value })}
                placeholder="Keterangan baris"
                className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-2.5 text-[13px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[38px] lg:text-[12px]"
              />
            </div>

            {allowRemove && lines.length > 2 && onRemoveLine ? (
              <button
                type="button"
                onClick={() => onRemoveLine(idx)}
                aria-label={`Hapus baris ${idx + 1}`}
                className="mt-5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#FCE8E6] hover:text-[#C5221F] lg:mt-0 lg:h-9 lg:w-9"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <span className="hidden lg:block" />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

interface BalancePreviewStripProps {
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
}

function BalancePreviewStrip({
  totalDebit,
  totalCredit,
  isBalanced,
}: BalancePreviewStripProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-4 py-3">
      <div className="font-metric flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#444746] tabular-nums">
        <span>
          Total Debit:{" "}
          <strong className="font-semibold text-[#1F1F1F]">
            {formatIdr(totalDebit)}
          </strong>
        </span>
        <span>
          Total Kredit:{" "}
          <strong className="font-semibold text-[#1F1F1F]">
            {formatIdr(totalCredit)}
          </strong>
        </span>
      </div>

      <StatusBadge
        variant={isBalanced ? "success" : "error"}
        icon={
          isBalanced ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : undefined
        }
      >
        {isBalanced ? "Seimbang (Debit = Kredit)" : "Belum Seimbang"}
      </StatusBadge>
    </div>
  );
}

interface DraftJournalSheetProps {
  open: boolean;
  editingDraftId: string | null;
  activePeriod: AccountingPeriod | undefined;
  accounts: ChartOfAccount[];
  entryDate: string;
  description: string;
  rationale: string;
  lines: LineDraftRow[];
  submitting: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onEntryDateChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onRationaleChange: (value: string) => void;
  onLinesChange: (updater: (prev: LineDraftRow[]) => LineDraftRow[]) => void;
  onSubmit: (e: FormEvent) => void;
}

export function DraftJournalSheet({
  open,
  editingDraftId,
  activePeriod,
  accounts,
  entryDate,
  description,
  rationale,
  lines,
  submitting,
  errorMsg,
  onClose,
  onEntryDateChange,
  onDescriptionChange,
  onRationaleChange,
  onLinesChange,
  onSubmit,
}: DraftJournalSheetProps) {
  const { totalDebit, totalCredit, isBalanced } = computeBalance(lines);

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={editingDraftId ? "Ubah Draf Jurnal" : "Buat Draf Jurnal Baru"}
      description="Susun jurnal berpasangan (Debit = Kredit). Posting ke Buku Besar tetap memerlukan persetujuan di Gerbang Persetujuan."
      maxWidthClass="max-w-[780px]"
    >
      <form
        onSubmit={onSubmit}
        data-testid="draft-journal-form"
        className="flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="draft-entry-date"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Tanggal Jurnal
            </label>
            <input
              id="draft-entry-date"
              type="date"
              required
              value={entryDate}
              min={activePeriod?.startDate}
              max={activePeriod?.endDate}
              onChange={(e) => onEntryDateChange(e.target.value)}
              className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="draft-description"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Deskripsi Transaksi
            </label>
            <input
              id="draft-description"
              type="text"
              required
              minLength={3}
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Contoh: Pembelian perlengkapan kemasan kedai"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="draft-rationale"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
          >
            Catatan / Dasar Pencatatan
          </label>
          <input
            id="draft-rationale"
            type="text"
            value={rationale}
            onChange={(e) => onRationaleChange(e.target.value)}
            placeholder="Opsional: nomor nota, bukti transfer, atau keterangan audit"
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
              Baris Debit &amp; Kredit
            </span>
            <button
              type="button"
              onClick={() =>
                onLinesChange((prev) => [
                  ...prev,
                  {
                    accountId: accounts[0]?.id ?? "",
                    debit: "",
                    credit: "",
                    memo: "",
                  },
                ])
              }
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#747775] bg-[#FFFFFF] px-3.5 text-[12px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] lg:min-h-[34px]"
            >
              <Plus className="h-3.5 w-3.5 text-[#0B57D0]" aria-hidden="true" />
              <span>Tambah Baris</span>
            </button>
          </div>

          <JournalLinesEditor
            lines={lines}
            accounts={accounts}
            allowRemove
            keyPrefix="draft-line"
            onChangeLine={(idx, patch) =>
              onLinesChange((prev) =>
                prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
              )
            }
            onRemoveLine={(idx) =>
              onLinesChange((prev) => prev.filter((_, i) => i !== idx))
            }
          />

          <BalancePreviewStrip
            totalDebit={totalDebit}
            totalCredit={totalCredit}
            isBalanced={isBalanced}
          />
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {errorMsg}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !isBalanced}
            data-testid="save-draft-journal-button"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-50 lg:min-h-[44px]"
          >
            {submitting
              ? "Menyimpan..."
              : editingDraftId
                ? "Simpan Perubahan Draf"
                : "Simpan Draf Jurnal"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}

interface CorrectionJournalSheetProps {
  target: JournalEntry | null;
  activePeriod: AccountingPeriod | undefined;
  accounts: ChartOfAccount[];
  corrDate: string;
  corrDescription: string;
  corrRationale: string;
  corrLines: LineDraftRow[];
  submitting: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onDateChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onRationaleChange: (value: string) => void;
  onLinesChange: (updater: (prev: LineDraftRow[]) => LineDraftRow[]) => void;
  onSubmit: (e: FormEvent) => void;
}

export function CorrectionJournalSheet({
  target,
  activePeriod,
  accounts,
  corrDate,
  corrDescription,
  corrRationale,
  corrLines,
  submitting,
  errorMsg,
  onClose,
  onDateChange,
  onDescriptionChange,
  onRationaleChange,
  onLinesChange,
  onSubmit,
}: CorrectionJournalSheetProps) {
  const { totalDebit, totalCredit, isBalanced } = computeBalance(corrLines);

  return (
    <ResponsiveSheet
      open={Boolean(target)}
      onClose={onClose}
      title={
        target
          ? `Ajukan Jurnal Koreksi atas ${target.entryNumber}`
          : "Ajukan Jurnal Koreksi"
      }
      description="Jurnal Terposting bersifat permanen dan tidak pernah diubah atau dihapus. Jurnal Koreksi baru akan diajukan melalui Gerbang Persetujuan."
      maxWidthClass="max-w-[780px]"
    >
      <form
        onSubmit={onSubmit}
        data-testid="correction-journal-form"
        className="flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="corr-date"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Tanggal Koreksi
            </label>
            <input
              id="corr-date"
              type="date"
              required
              value={corrDate}
              min={activePeriod?.startDate}
              max={activePeriod?.endDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="font-metric min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="corr-description"
              className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
            >
              Deskripsi Jurnal Koreksi
            </label>
            <input
              id="corr-description"
              type="text"
              required
              minLength={3}
              value={corrDescription}
              onChange={(e) => onDescriptionChange(e.target.value)}
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="corr-rationale"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
          >
            Alasan Koreksi (wajib dicatat di Jejak Audit)
          </label>
          <input
            id="corr-rationale"
            type="text"
            required
            minLength={5}
            value={corrRationale}
            onChange={(e) => onRationaleChange(e.target.value)}
            placeholder="Contoh: Pembalikan klasifikasi akun sesuai faktur revisi pemasok"
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
            Baris Pembalikan / Penyesuaian
          </span>
          <JournalLinesEditor
            lines={corrLines}
            accounts={accounts}
            allowRemove={false}
            keyPrefix="corr-line"
            onChangeLine={(idx, patch) =>
              onLinesChange((prev) =>
                prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
              )
            }
          />
          <BalancePreviewStrip
            totalDebit={totalDebit}
            totalCredit={totalCredit}
            isBalanced={isBalanced}
          />
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {errorMsg}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !isBalanced}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-50 lg:min-h-[44px]"
          >
            {submitting ? "Mengajukan..." : "Ajukan Jurnal Koreksi"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}

interface ClosePeriodSheetProps {
  open: boolean;
  activePeriod: AccountingPeriod | undefined;
  rationale: string;
  submitting: boolean;
  errorMsg: string | null;
  onClose: () => void;
  onRationaleChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
}

export function ClosePeriodSheet({
  open,
  activePeriod,
  rationale,
  submitting,
  errorMsg,
  onClose,
  onRationaleChange,
  onSubmit,
}: ClosePeriodSheetProps) {
  return (
    <ResponsiveSheet
      open={open && Boolean(activePeriod)}
      onClose={onClose}
      title={
        activePeriod
          ? `Ajukan Tutup Buku Periode ${activePeriod.label}`
          : "Ajukan Tutup Buku"
      }
      description="Setelah disetujui di Gerbang Persetujuan, Periode Akuntansi ini akan dikunci permanen."
      maxWidthClass="max-w-[520px]"
    >
      <form
        onSubmit={onSubmit}
        data-testid="close-period-form"
        className="flex flex-col gap-4"
      >
        <div className="flex items-start gap-2.5 rounded-xl bg-[#FEF7E0] p-3.5 text-[#8A4F00]">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="text-[13px] leading-[18px]">
            Periode berstatus <strong>Tutup Buku</strong> tidak dapat menerima
            Draf Jurnal baru, pengajuan koreksi, maupun perubahan entri.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="close-period-rationale"
            className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#1F1F1F]"
          >
            Alasan / Catatan Tutup Buku (wajib)
          </label>
          <input
            id="close-period-rationale"
            type="text"
            required
            minLength={5}
            value={rationale}
            onChange={(e) => onRationaleChange(e.target.value)}
            placeholder="Contoh: Seluruh transaksi & rekonsiliasi selesai diverifikasi"
            className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[42px]"
          />
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
          >
            {errorMsg}
          </p>
        )}

        <footer className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[44px]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60 lg:min-h-[44px]"
          >
            {submitting ? "Mengirim..." : "Kirim ke Gerbang Persetujuan"}
          </button>
        </footer>
      </form>
    </ResponsiveSheet>
  );
}
