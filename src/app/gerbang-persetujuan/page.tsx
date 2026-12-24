"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle, CheckCircle2, ChevronDown, Edit3, Eye, FileText, Landmark, Lock,
  PauseCircle, ShieldCheck, XCircle,
} from "lucide-react";
import { useArvaOptional } from "@/components/arva";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { DocumentPreviewModal } from "@/components/documents/document-preview-modal";
import { useEntityWorkspace } from "@/components/entity-context";
import {
  PostingCelebration,
  ShimmerSkeleton,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from "@/components/motion";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { formatDateId, formatDateTimeId, formatIdr } from "@/lib/format";
import type {
  ApprovalRequest, ApprovalRequestStatus, ApprovalRequestType,
  ChartOfAccount, JournalEntry,
} from "@/types/domain";

const TYPE_LABELS: Record<ApprovalRequestType, string> = {
  POST_JOURNAL: "Posting Draf Jurnal ke Buku Besar",
  CORRECTION_JOURNAL: "Posting Jurnal Koreksi",
  CLOSE_PERIOD: "Tutup Buku Periode Akuntansi",
  FINALIZE_TAX_SUMMARY: "Finalisasi Ringkasan Pajak",
};

const STATUS_META: Record<
  ApprovalRequestStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  PENDING: { label: "Menunggu Keputusan", variant: "warning" },
  APPROVED: { label: "Disetujui", variant: "success" },
  EDITED_AND_APPROVED: { label: "Diubah & Disetujui", variant: "success" },
  REJECTED: { label: "Ditolak", variant: "error" },
};

const INPUT_CLASS =
  "min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 py-2 text-[14px] text-[#1F1F1F] lg:min-h-[40px] lg:text-[13px]";
const BTN_BASE =
  "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full px-5 text-[14px] font-medium transition-colors disabled:opacity-50 lg:min-h-[44px]";
const BTN_OUTLINE = `${BTN_BASE} border border-[#747775] bg-[#FFFFFF] text-[#1F1F1F] hover:bg-[#F1F3F4]`;

interface EditLineState {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

function getRequestTitle(req: ApprovalRequest): string {
  if (req.journalEntry) {
    return `${req.journalEntry.entryNumber} • ${req.journalEntry.description}`;
  }
  if (req.requestType === "FINALIZE_TAX_SUMMARY" && req.period) {
    return `Finalisasi Ringkasan Pajak Periode ${req.period.label}`;
  }
  if (req.period) return `Tutup Buku Periode ${req.period.label}`;
  return req.rationale || TYPE_LABELS[req.requestType];
}

function readStringField(
  record: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const val = record?.[key];
  return typeof val === "string" && val.length > 0 ? val : null;
}

function readNumberField(
  record: Record<string, unknown> | null | undefined,
  key: string,
): number | null {
  const val = record?.[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function resolveSourceDocumentId(req: ApprovalRequest): string | null {
  if (req.journalEntry?.sourceDocumentId) {
    return req.journalEntry.sourceDocumentId;
  }
  const ev = req.evidenceSummary.find(
    (item) =>
      typeof item.refId === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        item.refId,
      ) &&
      item.refId !== req.journalEntry?.id &&
      /dokumen|nota|faktur|bukti|mutasi/i.test(item.label),
  );
  return ev?.refId ?? null;
}

function formatRequestRationale(rationale: string | null | undefined, isPending: boolean): string {
  if (!rationale) return "Tidak ada catatan pengajuan.";
  if (isPending) return rationale;
  return rationale.replace(/\s*[—–-]\s*menunggu persetujuan manusia\.?$/i, "").trim() || rationale;
}

function JournalLinesPreview({ entry }: { entry: JournalEntry }) {
  const isBalanced = Math.round(entry.totalDebit * 100) === Math.round(entry.totalCredit * 100);
  const balancedBadge = (
    <StatusBadge
      variant={isBalanced ? "success" : "error"}
      icon={isBalanced ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : undefined}
    >
      {isBalanced ? "Seimbang" : "Tidak Seimbang"}
    </StatusBadge>
  );

  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-[#DADCE0] md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#DADCE0] bg-[#F1F3F4] text-[12px] font-semibold text-[#444746]">
                <th scope="col" className="px-4 py-2.5">Kode &amp; Nama Akun</th>
                <th scope="col" className="px-4 py-2.5">Catatan</th>
                <th scope="col" className="w-36 px-4 py-2.5 text-right">Debit (Rp)</th>
                <th scope="col" className="w-36 px-4 py-2.5 text-right">Kredit (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DADCE0]">
              {entry.lines.map((line) => (
                <tr key={line.id} className="bg-[#FFFFFF] text-[13px] transition-colors hover:bg-[#F8F9FA]">
                  <td className="px-4 py-2.5 font-medium text-[#1F1F1F]">
                    <span className="font-metric mr-2 text-[#5F6368] tabular-nums">{line.accountCode}</span>
                    <span>{line.accountName}</span>
                  </td>
                  <td className="px-4 py-2.5 text-[#444746]">{line.memo || "-"}</td>
                  <td className="font-metric px-4 py-2.5 text-right font-medium text-[#1F1F1F] tabular-nums">
                    {line.debit > 0 ? formatIdr(line.debit) : "-"}
                  </td>
                  <td className="font-metric px-4 py-2.5 text-right font-medium text-[#1F1F1F] tabular-nums">
                    {line.credit > 0 ? formatIdr(line.credit) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#DADCE0] bg-[#F8F9FA] text-[13px] font-semibold text-[#1F1F1F]">
                <td className="px-4 py-2.5">Total ({formatDateId(entry.entryDate)})</td>
                <td className="px-4 py-2.5">{balancedBadge}</td>
                <td className="font-metric px-4 py-2.5 text-right tabular-nums">{formatIdr(entry.totalDebit)}</td>
                <td className="font-metric px-4 py-2.5 text-right tabular-nums">{formatIdr(entry.totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="divide-y divide-[#DADCE0] overflow-hidden rounded-xl border border-[#DADCE0] md:hidden">
        {entry.lines.map((line) => {
          const isDebit = line.debit > 0;
          return (
            <div key={line.id} className="flex items-start justify-between gap-3 bg-[#FFFFFF] px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-5 text-[#1F1F1F]">
                  <span className="font-metric mr-1.5 text-[#5F6368] tabular-nums">{line.accountCode}</span>
                  <span>{line.accountName}</span>
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex rounded-full bg-[#F1F3F4] px-2 py-0.5 text-[11px] font-semibold text-[#444746]">
                    {isDebit ? "Debit" : "Kredit"}
                  </span>
                  {line.memo && <span className="text-[12px] text-[#5F6368]">{line.memo}</span>}
                </div>
              </div>
              <span className="font-metric shrink-0 text-[13px] font-semibold text-[#1F1F1F] tabular-nums">
                {formatIdr(isDebit ? line.debit : line.credit)}
              </span>
            </div>
          );
        })}
        <div className="flex items-center justify-between gap-2 bg-[#F8F9FA] px-3.5 py-3">
          <span className="text-[13px] font-semibold text-[#1F1F1F]">
            {isBalanced ? "Total Seimbang" : "Total Jurnal"}
          </span>
          <StatusBadge
            variant={isBalanced ? "success" : "error"}
            icon={isBalanced ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : undefined}
          >
            <span className="font-metric tabular-nums">{formatIdr(entry.totalDebit)}</span>
          </StatusBadge>
        </div>
      </div>
    </>
  );
}

function EditAndApprovePanel({
  reqId, accounts, description, reason, lines, totalDebit, totalCredit, balanced, busy,
  onDescriptionChange, onReasonChange, onLinesChange, onCancel, onSubmit,
}: {
  reqId: string; accounts: ChartOfAccount[]; description: string; reason: string;
  lines: EditLineState[]; totalDebit: number; totalCredit: number; balanced: boolean; busy: boolean;
  onDescriptionChange: (val: string) => void; onReasonChange: (val: string) => void;
  onLinesChange: React.Dispatch<React.SetStateAction<EditLineState[]>>;
  onCancel: () => void; onSubmit: () => void;
}) {
  const updateLine = (idx: number, patch: Partial<EditLineState>) =>
    onLinesChange((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#1A73E8]/40 bg-[#F8F9FA] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-[#041E49]">
          Ubah &amp; Setujui Jurnal sebelum diposting ke Buku Besar
        </p>
        <StatusBadge variant={balanced ? "success" : "error"}>
          {balanced ? "Seimbang" : "Belum Seimbang"}
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`edit-desc-${reqId}`} className="block text-[12px] font-semibold text-[#444746]">
            Deskripsi Jurnal
          </label>
          <input
            id={`edit-desc-${reqId}`}
            type="text"
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </div>
        <div>
          <label htmlFor={`edit-reason-${reqId}`} className="block text-[12px] font-semibold text-[#444746]">
            Catatan Penyesuaian (Jejak Audit)
          </label>
          <input
            id={`edit-reason-${reqId}`}
            type="text"
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="Contoh: Penyesuaian nominal sesuai bukti asli"
            className={`mt-1 ${INPUT_CLASS}`}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="hidden grid-cols-12 gap-2 px-1 text-[12px] font-semibold text-[#5F6368] lg:grid">
          <span className="col-span-4">Akun</span>
          <span className="col-span-2">Debit (Rp)</span>
          <span className="col-span-2">Kredit (Rp)</span>
          <span className="col-span-4">Catatan Baris</span>
        </div>

        {lines.map((line, idx) => (
          <div
            key={`edit-line-${reqId}-${idx}`}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-3 lg:grid-cols-12 lg:items-center lg:gap-2 lg:p-2.5"
          >
            <div className="lg:col-span-4">
              <label htmlFor={`edit-acc-${reqId}-${idx}`} className="mb-1 block text-[11px] font-semibold text-[#5F6368] lg:hidden">
                Akun Baris {idx + 1}
              </label>
              <div className="relative flex items-center">
                <select
                  id={`edit-acc-${reqId}-${idx}`}
                  value={line.accountId}
                  onChange={(e) => updateLine(idx, { accountId: e.target.value })}
                  className="w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] py-[13px] pr-8 pl-3 text-[14px] leading-5 text-[#1F1F1F] lg:py-[9px] lg:text-[13px] lg:leading-5"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.code} • {acc.name}</option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#5F6368]"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:col-span-4">
              <div>
                <label htmlFor={`edit-debit-${reqId}-${idx}`} className="mb-1 block text-[11px] font-semibold text-[#5F6368] lg:hidden">
                  Debit (Rp)
                </label>
                <input
                  id={`edit-debit-${reqId}-${idx}`}
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={line.debit}
                  onChange={(e) => updateLine(idx, { debit: e.target.value, credit: e.target.value ? "" : line.credit })}
                  placeholder="0"
                  className={`font-metric text-right tabular-nums ${INPUT_CLASS}`}
                />
              </div>
              <div>
                <label htmlFor={`edit-credit-${reqId}-${idx}`} className="mb-1 block text-[11px] font-semibold text-[#5F6368] lg:hidden">
                  Kredit (Rp)
                </label>
                <input
                  id={`edit-credit-${reqId}-${idx}`}
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={line.credit}
                  onChange={(e) => updateLine(idx, { credit: e.target.value, debit: e.target.value ? "" : line.debit })}
                  placeholder="0"
                  className={`font-metric text-right tabular-nums ${INPUT_CLASS}`}
                />
              </div>
            </div>

            <div className="lg:col-span-4">
              <label htmlFor={`edit-memo-${reqId}-${idx}`} className="mb-1 block text-[11px] font-semibold text-[#5F6368] lg:hidden">
                Catatan Baris
              </label>
              <input
                id={`edit-memo-${reqId}-${idx}`}
                type="text"
                value={line.memo}
                onChange={(e) => updateLine(idx, { memo: e.target.value })}
                placeholder="Catatan baris jurnal"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 border-t border-[#DADCE0] pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="font-metric text-[13px] text-[#444746] tabular-nums">
          <span>Debit: </span>
          <strong className="font-semibold text-[#1F1F1F]">{formatIdr(totalDebit)}</strong>
          <span> &bull; Kredit: </span>
          <strong className="font-semibold text-[#1F1F1F]">{formatIdr(totalCredit)}</strong>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <button type="button" onClick={onCancel} className={BTN_OUTLINE}>
            Batal
          </button>
          <button
            type="button"
            disabled={busy || !balanced}
            onClick={onSubmit}
            className={`${BTN_BASE} bg-[#1A73E8] text-[#FFFFFF] hover:bg-[#1557B0]`}
          >
            Simpan &amp; Setujui Posting
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GerbangPersetujuanPage() {
  const { context, activeEntityId, refreshContext, showNotice } = useEntityWorkspace();
  const arva = useArvaOptional();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<"PENDING" | "HISTORY">("PENDING");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editLines, setEditLines] = useState<EditLineState[]>([]);
  const [previewTarget, setPreviewTarget] = useState<{
    documentId: string;
    journalEntry: JournalEntry | null;
  } | null>(null);
  const [celebration, setCelebration] = useState<{
    visible: boolean;
    label: string;
    subtitle: string;
  }>({ visible: false, label: "TERPOSTING", subtitle: "" });
  const celebrationTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current !== undefined) {
        window.clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  const fetchApprovals = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/approvals`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat antrean persetujuan");
      setRequests((data.requests as ApprovalRequest[]) ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat antrean persetujuan");
    } finally {
      setLoading(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    setEditingId(null);
    setRejectingId(null);
    setRejectReason("");
    setEditReason("");
    void fetchApprovals();
  }, [fetchApprovals]);

  if (!context) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6 text-[14px] text-[#444746]">
        Memuat Gerbang Persetujuan...
      </div>
    );
  }

  const pendingRequests = requests.filter((r) => r.status === "PENDING");
  const historyRequests = requests.filter((r) => r.status !== "PENDING");
  const visibleRequests = tab === "PENDING" ? pendingRequests : historyRequests;

  const startEditAndApprove = (req: ApprovalRequest) => {
    if (!req.journalEntry || req.requestType === "CLOSE_PERIOD" || req.requestType === "FINALIZE_TAX_SUMMARY") {
      return;
    }
    setRejectingId(null);
    setEditingId(req.id);
    setEditDescription(req.journalEntry.description);
    setEditReason("");
    setEditLines(
      req.journalEntry.lines.map((line) => ({
        accountId: line.accountId,
        debit: line.debit > 0 ? String(line.debit) : "",
        credit: line.credit > 0 ? String(line.credit) : "",
        memo: line.memo,
      })),
    );
  };

  const editTotalDebit = editLines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0);
  const editTotalCredit = editLines.reduce((sum, line) => sum + (Number(line.credit) || 0), 0);
  const editBalanced =
    editTotalDebit > 0 && Math.round(editTotalDebit * 100) === Math.round(editTotalCredit * 100);

  const executeDecision = async (
    req: ApprovalRequest,
    decision: "APPROVE" | "EDIT_AND_APPROVE" | "REJECT",
  ) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      const payload: Record<string, unknown> = {
        decision,
        actor: "Akuntan Peninjau",
        reason:
          decision === "REJECT"
            ? rejectReason
            : decision === "EDIT_AND_APPROVE"
              ? editReason || "Disetujui dengan penyesuaian akuntan"
              : "Disetujui oleh akuntan melalui Gerbang Persetujuan",
      };

      if (decision === "EDIT_AND_APPROVE") {
        payload.editedJournal = {
          description: editDescription,
          rationale: editReason,
          lines: editLines.map((line) => ({
            accountId: line.accountId,
            debit: Number(line.debit) || 0,
            credit: Number(line.credit) || 0,
            memo: line.memo,
          })),
        };
      }

      const res = await fetch(`/api/entities/${activeEntityId}/approvals/${req.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses keputusan");

      setRejectingId(null);
      setRejectReason("");
      setEditingId(null);
      await Promise.all([fetchApprovals(), refreshContext()]);

      const message =
        decision === "REJECT"
          ? "Pengajuan ditolak dan dicatat di Jejak Audit. Buku Besar tidak berubah."
          : req.requestType === "CLOSE_PERIOD"
            ? "Periode Akuntansi berhasil dikunci (Tutup Buku) dan dicatat di Jejak Audit."
            : req.requestType === "FINALIZE_TAX_SUMMARY"
              ? "Ringkasan Pajak berhasil difinalisasi dan dicatat di Jejak Audit."
              : "Jurnal Terposting berhasil dibukukan secara permanen ke Buku Besar.";
      showNotice(message);
      if (decision !== "REJECT") {
        if (celebrationTimerRef.current !== undefined) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        setCelebration({
          visible: true,
          label:
            req.requestType === "CLOSE_PERIOD"
              ? "TUTUP BUKU"
              : req.requestType === "FINALIZE_TAX_SUMMARY"
                ? "DIFINALISASI"
                : "TERPOSTING",
          subtitle: message,
        });
        celebrationTimerRef.current = window.setTimeout(() => {
          setCelebration((prev) => ({ ...prev, visible: false }));
        }, 2800);
      }
      arva?.triggerReaction(decision === "REJECT" ? "understanding" : "thanks", {
        durationMs: 4500,
        bubble: {
          title: decision === "REJECT" ? "Pengajuan Ditolak" : "Terima Kasih!",
          message,
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memproses keputusan");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PostingCelebration
        visible={celebration.visible}
        label={celebration.label}
        subtitle={celebration.subtitle}
      />
      <section className="flex flex-col gap-1.5">
        <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0B57D0]">
          Kendali Manusia (HITL) • {context.entity.name}
        </span>
        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.2px] text-[#1F1F1F] lg:text-[24px] lg:leading-8">
          Gerbang Persetujuan
        </h1>
        <p className="max-w-3xl text-[14px] leading-5 text-[#444746]">
          Tidak ada catatan yang masuk ke Buku Besar resmi sebelum Anda memeriksa
          bukti, rincian Debit/Kredit, dan dampaknya di sini.
        </p>
      </section>

      <div
        className="no-scrollbar flex items-center gap-4 overflow-x-auto border-b border-[#DADCE0] sm:gap-6 lg:gap-8"
        role="tablist"
        aria-label="Filter status persetujuan"
      >
        {(
          [
            { key: "PENDING", id: "approval-tab-pending", label: "Menunggu Persetujuan", count: pendingRequests.length },
            { key: "HISTORY", id: "approval-tab-history", label: "Riwayat Keputusan", count: historyRequests.length },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              id={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="approval-tabpanel"
              data-testid={item.id}
              onClick={() => setTab(item.key)}
              className={`relative inline-flex min-h-[48px] shrink-0 items-center justify-center whitespace-nowrap px-1 text-[13px] leading-5 transition-colors duration-150 ease-out sm:text-[14px] ${
                active
                  ? "font-semibold text-[#0B57D0]"
                  : "font-medium text-[#444746] hover:text-[#1F1F1F]"
              }`}
            >
              <span className="whitespace-nowrap">
                {item.label} (<span className="font-metric tabular-nums">{item.count}</span>)
              </span>
              {active && (
                <motion.span
                  layoutId="approval-tab-underline"
                  transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
                  className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-[#1A73E8]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] px-4 py-3 text-[13px] font-medium text-[#B3261E]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section
        id="approval-tabpanel"
        role="tabpanel"
        aria-labelledby={tab === "PENDING" ? "approval-tab-pending" : "approval-tab-history"}
      >
        {loading ? (
          <div className="flex flex-col gap-4" role="status" aria-label="Memuat antrean Gerbang Persetujuan...">
            {[0, 1].map((idx) => (
              <div key={idx} className="flex flex-col gap-3 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6">
                <ShimmerSkeleton className="h-5 w-44" />
                <ShimmerSkeleton className="h-6 w-80 max-w-full" />
                <ShimmerSkeleton className="h-20 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6">
            <div className="flex items-center gap-2.5 text-[16px] font-semibold text-[#1F1F1F]">
              <ShieldCheck className="h-5 w-5 text-[#137333]" aria-hidden="true" />
              <span>
                {tab === "PENDING" ? "Tidak Ada Pengajuan Tertunda" : "Belum Ada Riwayat Keputusan"}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-[14px] leading-5 text-[#444746]">
              Posting Draf Jurnal ke Buku Besar, pembuatan Jurnal Koreksi, Tutup Buku
              Periode Akuntansi, dan finalisasi Ringkasan Pajak diblokir oleh sistem
              sampai disetujui secara eksplisit di halaman ini.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {visibleRequests.map((req) => {
              const isPending = req.status === "PENDING";
              const statusMeta = STATUS_META[req.status];
              const canEditAndApprove =
                Boolean(req.journalEntry) &&
                req.requestType !== "CLOSE_PERIOD" &&
                req.requestType !== "FINALIZE_TAX_SUMMARY";
              const taxRegimeCode = readStringField(req.proposedState, "taxRegime");
              const taxNetPayable = readNumberField(req.proposedState, "netTaxPayable");
              const taxPeriodLabel =
                readStringField(req.proposedState, "periodLabel") ?? req.period?.label ?? "Periode aktif";
              const sourceDocId = resolveSourceDocumentId(req);
              const cardBorderAccent = isPending
                ? "border-l-4 border-l-[#F9AB00]"
                : req.status === "REJECTED"
                  ? "border-l-4 border-l-[#C5221F]"
                  : "border-l-4 border-l-[#137333]";

              return (
                <motion.article
                  key={req.id}
                  data-testid="approval-request-card"
                  initial={prefersReducedMotion ? false : { opacity: 0.01, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING_GENTLE}
                  className={`overflow-hidden rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] ${cardBorderAccent}`}
                >
                  <div className={`flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between lg:px-6 ${
                    isPending ? "border-b border-[#F9AB00]/30 bg-[#FEF7E0]" : "border-b border-[#DADCE0] bg-[#F8F9FA]"
                  }`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        variant={statusMeta.variant}
                        icon={
                          isPending ? <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /> :
                          req.status === "REJECTED" ? <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> :
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        }
                      >
                        {statusMeta.label}
                      </StatusBadge>
                      <span className="inline-flex items-center rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1 text-[12px] font-medium leading-4 text-[#444746]">
                        {TYPE_LABELS[req.requestType]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-4 text-[#444746]">
                      <span>Diajukan oleh <strong className="font-semibold text-[#1F1F1F]">{req.requestedBy}</strong></span>
                      <span aria-hidden="true">&bull;</span>
                      <span className="font-metric tabular-nums">{formatDateTimeId(req.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 p-4 lg:p-6">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                      <h2 className="text-[16px] font-semibold leading-6 text-[#1F1F1F] lg:text-[18px]">
                        {getRequestTitle(req)}
                      </h2>
                      {req.decidedAt && (
                        <div className="shrink-0 text-[12px] leading-4 text-[#5F6368] sm:text-right">
                          <p>
                            Diputuskan oleh: <strong className="font-semibold text-[#1F1F1F]">{req.decisionBy}</strong>
                          </p>
                          <p className="font-metric tabular-nums">{formatDateTimeId(req.decidedAt)}</p>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-[#DADCE0]/80 bg-[#F8F9FA] p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                          Alasan / Rasional Pengajuan
                        </p>
                        <p className="mt-1.5 text-[13px] leading-5 text-[#1F1F1F]">
                          {formatRequestRationale(req.rationale, isPending)}
                        </p>
                        {req.decisionReason && (
                          <p className="mt-2.5 border-t border-[#DADCE0] pt-2 text-[13px] leading-5 text-[#444746]">
                            <strong className="font-semibold text-[#1F1F1F]">Catatan Keputusan:</strong>{" "}
                            {req.decisionReason}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-[#DADCE0]/80 bg-[#F8F9FA] p-3.5">
                        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Bukti &amp; Referensi Terkait</span>
                        </p>
                        <ul className="mt-1.5 space-y-1 text-[13px] leading-5 text-[#444746]">
                          {req.evidenceSummary.length > 0 ? (
                            req.evidenceSummary.map((ev) => (
                              <li key={`${ev.label}-${ev.detail}`}>
                                <strong className="font-semibold text-[#1F1F1F]">{ev.label}:</strong> {ev.detail}
                              </li>
                            ))
                          ) : (
                            <li>Tidak ada lampiran bukti tambahan.</li>
                          )}
                        </ul>
                        {sourceDocId && (
                          <button
                            type="button"
                            data-testid="approval-preview-document-button"
                            onClick={() =>
                              setPreviewTarget({
                                documentId: sourceDocId,
                                journalEntry: req.journalEntry,
                              })
                            }
                            className="mt-3 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#0B57D0] transition-colors hover:bg-[#F1F3F4] lg:min-h-[38px]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pratinjau Dokumen Sumber</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {req.journalEntry && editingId !== req.id && (
                      <JournalLinesPreview entry={req.journalEntry} />
                    )}

                    {req.requestType === "CLOSE_PERIOD" && req.period && (
                      <div className="flex items-start gap-3 rounded-xl border border-[#F9AB00]/50 bg-[#FEF7E0] px-4 py-3 text-[13px] leading-5 text-[#8A4F00]">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A4F00]" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-[#1F1F1F]">
                            Dampak Penguncian Periode Akuntansi
                          </p>
                          <p className="mt-0.5 text-[#444746]">
                            Status periode <strong className="font-semibold text-[#1F1F1F]">{req.period.label}</strong>{" "}
                            akan berubah dari <strong className="font-semibold text-[#1F1F1F]">Terbuka</strong> menjadi{" "}
                            <strong className="font-semibold text-[#1F1F1F]">Tutup Buku (Terkunci Permanen)</strong>.
                            Setelah dikunci, tidak ada Jurnal Terposting baru yang dapat dibukukan pada periode ini.
                          </p>
                        </div>
                      </div>
                    )}

                    {req.requestType === "FINALIZE_TAX_SUMMARY" && (
                      <div className="flex items-start gap-3 rounded-xl border border-[#1A73E8]/30 bg-[#E8F0FE] px-4 py-3 text-[13px] leading-5 text-[#041E49]">
                        <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#0B57D0]" aria-hidden="true" />
                        <div>
                          <p className="font-semibold text-[#041E49]">
                            Dampak Finalisasi Ringkasan Pajak
                          </p>
                          <p className="mt-0.5 text-[#1F1F1F]">
                            Ringkasan Pajak periode <strong className="font-semibold">{taxPeriodLabel}</strong> (
                            {taxRegimeCode === "PPN_PKP" ? "Rezim PKP PPN 11%" : "Rezim PPh Final UMKM 0,5%"})
                            {taxNetPayable !== null && (
                              <>
                                {" "}dengan posisi pajak{" "}
                                <strong className="font-metric font-semibold tabular-nums">
                                  {formatIdr(taxNetPayable)}
                                </strong>
                              </>
                            )}{" "}
                            akan dikunci berstatus <strong className="font-semibold">FINALIZED</strong> dan tidak
                            dapat dihitung ulang.
                          </p>
                        </div>
                      </div>
                    )}

                    <AnimatePresence initial={false}>
                      {editingId === req.id && req.journalEntry && canEditAndApprove && (
                        <motion.div
                          key="edit-panel"
                          initial={prefersReducedMotion ? false : { opacity: 0.01, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={SPRING_GENTLE}
                        >
                          <EditAndApprovePanel
                            reqId={req.id}
                            accounts={context.accounts}
                            description={editDescription}
                            reason={editReason}
                            lines={editLines}
                            totalDebit={editTotalDebit}
                            totalCredit={editTotalCredit}
                            balanced={editBalanced}
                            busy={busyId === req.id}
                            onDescriptionChange={setEditDescription}
                            onReasonChange={setEditReason}
                            onLinesChange={setEditLines}
                            onCancel={() => setEditingId(null)}
                            onSubmit={() => void executeDecision(req, "EDIT_AND_APPROVE")}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <AnimatePresence initial={false}>
                      {rejectingId === req.id && (
                        <motion.div
                          key="reject-panel"
                          initial={prefersReducedMotion ? false : { opacity: 0.01, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                          transition={SPRING_GENTLE}
                          className="flex flex-col gap-3 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6]/50 p-4"
                        >
                        <label htmlFor={`reject-reason-${req.id}`} className="block text-[13px] font-semibold text-[#B3261E]">
                          Alasan Penolakan (wajib dicatat di Jejak Audit)
                        </label>
                        <input
                          id={`reject-reason-${req.id}`}
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Contoh: Klasifikasi akun beban tidak sesuai bukti nota"
                          className={INPUT_CLASS}
                        />
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason("");
                            }}
                            className={BTN_OUTLINE}
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id || rejectReason.trim().length < 3}
                            onClick={() => void executeDecision(req, "REJECT")}
                            data-testid="confirm-reject-button"
                            className={`${BTN_BASE} bg-[#C5221F] text-[#FFFFFF] hover:bg-[#B3261E]`}
                          >
                            Konfirmasi Tolak
                          </button>
                        </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {isPending && editingId !== req.id && rejectingId !== req.id && (
                    <div className="flex flex-col-reverse gap-2.5 border-t border-[#DADCE0] bg-[#FFFFFF] px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => {
                          setEditingId(null);
                          setRejectingId(req.id);
                          setRejectReason("");
                        }}
                        data-testid="reject-approval-button"
                        className={`${BTN_BASE} w-full border border-[#C5221F]/40 bg-[#FFFFFF] text-[#C5221F] hover:bg-[#FCE8E6]/60 sm:w-auto`}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Tolak</span>
                      </button>

                      <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
                        {canEditAndApprove && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => startEditAndApprove(req)}
                            data-testid="edit-approve-button"
                            className={`${BTN_OUTLINE} w-full sm:w-auto`}
                          >
                            <Edit3 className="h-4 w-4 text-[#444746]" aria-hidden="true" />
                            <span>Ubah &amp; Setujui</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void executeDecision(req, "APPROVE")}
                          data-testid="approve-button"
                          className={`${BTN_BASE} w-full bg-[#1A73E8] px-6 text-[#FFFFFF] hover:bg-[#1557B0] sm:w-auto`}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Setujui &amp; Posting</span>
                        </button>
                      </div>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      <DocumentPreviewModal
        open={Boolean(previewTarget)}
        entityId={activeEntityId}
        documentId={previewTarget?.documentId ?? null}
        proposedJournal={previewTarget?.journalEntry ?? null}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}
