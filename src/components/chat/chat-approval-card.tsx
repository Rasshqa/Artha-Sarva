"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { formatIdr } from "@/lib/format";
import type { ApprovalRequest, ApprovalRequestType } from "@/types/domain";

const REQUEST_TYPE_LABELS: Record<ApprovalRequestType, string> = {
  POST_JOURNAL: "Posting Jurnal",
  CORRECTION_JOURNAL: "Jurnal Koreksi",
  CLOSE_PERIOD: "Tutup Buku Periode",
  FINALIZE_TAX_SUMMARY: "Finalisasi Ringkasan Pajak",
};

const STATUS_META: Record<
  ApprovalRequest["status"],
  { label: string; variant: StatusBadgeVariant }
> = {
  PENDING: { label: "PENDING", variant: "warning" },
  APPROVED: { label: "Disetujui", variant: "success" },
  EDITED_AND_APPROVED: { label: "Diubah & Disetujui", variant: "success" },
  REJECTED: { label: "Ditolak", variant: "error" },
};

export function ChatApprovalCard({
  entityId,
  approval,
  onDecided,
}: {
  entityId: string;
  approval: ApprovalRequest;
  onDecided: (updated: ApprovalRequest, action: "APPROVE" | "REJECT") => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isPending = approval.status === "PENDING";
  const isJournalType =
    approval.requestType === "POST_JOURNAL" ||
    approval.requestType === "CORRECTION_JOURNAL";
  const journal = approval.journalEntry;
  const isBalanced =
    journal !== null &&
    Math.abs(journal.totalDebit - journal.totalCredit) < 0.01;
  const statusMeta = STATUS_META[approval.status];

  const handleDecision = async (action: "APPROVE" | "REJECT") => {
    setErrorMsg(null);
    if (action === "REJECT" && rejectReason.trim().length < 3) {
      setErrorMsg("Alasan penolakan wajib diisi minimal 3 karakter.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/entities/${entityId}/approvals/${approval.id}/decide`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            action === "REJECT"
              ? { decision: "REJECT", reason: rejectReason.trim() }
              : { decision: "APPROVE" },
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses keputusan Gerbang Persetujuan");
      }
      setShowRejectForm(false);
      setRejectReason("");
      await onDecided(data.approval as ApprovalRequest, action);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses keputusan",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="chat-approval-card"
      data-approval-id={approval.id}
      data-approval-status={approval.status}
      className={`mt-2.5 flex flex-col gap-2.5 rounded-xl border p-3 ${
        isPending
          ? "border-[#F9AB00]/70 border-l-4 border-l-[#F9AB00] bg-[#FEF7E0]/60"
          : approval.status === "REJECTED"
            ? "border-[#F5C2C0] bg-[#FCE8E6]/50"
            : "border-[#CEEAD6] bg-[#E6F4EA]/55"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <ShieldCheck
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isPending
                ? "text-[#8A4F00]"
                : approval.status === "REJECTED"
                  ? "text-[#B3261E]"
                  : "text-[#137333]"
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold leading-4 text-[#1F1F1F]">
              Gerbang Persetujuan: {REQUEST_TYPE_LABELS[approval.requestType]}
            </p>
            {journal && (
              <p className="mt-0.5 text-[11px] leading-4 text-[#444746]">
                <code className="font-metric font-semibold text-[#1F1F1F]">
                  {journal.entryNumber}
                </code>{" "}
                &bull; {journal.description}
              </p>
            )}
            {!journal && approval.period && (
              <p className="mt-0.5 text-[11px] leading-4 text-[#444746]">
                Periode:{" "}
                <strong className="font-semibold text-[#1F1F1F]">
                  {approval.period.label}
                </strong>
              </p>
            )}
          </div>
        </div>
        <StatusBadge variant={statusMeta.variant} dot>
          {statusMeta.label}
        </StatusBadge>
      </div>

      {journal && journal.lines.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[#DADCE0] bg-[#FFFFFF]">
          <table className="w-full min-w-[260px] text-left text-[11px] leading-4">
            <thead className="border-b border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]">
              <tr>
                <th className="px-2.5 py-1.5 font-semibold">Akun</th>
                <th className="px-2 py-1.5 text-right font-semibold">Debit</th>
                <th className="px-2.5 py-1.5 text-right font-semibold">Kredit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4]">
              {journal.lines.map((line) => (
                <tr key={line.id}>
                  <td className="px-2.5 py-1.5 text-[#1F1F1F]">
                    <span className="font-metric font-medium text-[#5F6368]">
                      {line.accountCode}
                    </span>{" "}
                    {line.accountName}
                  </td>
                  <td className="font-metric px-2 py-1.5 text-right tabular-nums text-[#1F1F1F]">
                    {line.debit > 0 ? formatIdr(line.debit) : "-"}
                  </td>
                  <td className="font-metric px-2.5 py-1.5 text-right tabular-nums text-[#1F1F1F]">
                    {line.credit > 0 ? formatIdr(line.credit) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-[#DADCE0] bg-[#F8F9FA] font-semibold">
              <tr>
                <td className="px-2.5 py-1.5 text-[#1F1F1F]">
                  Total{" "}
                  <span
                    className={isBalanced ? "text-[#137333]" : "text-[#B3261E]"}
                  >
                    ({isBalanced ? "Seimbang" : "Tidak Seimbang"})
                  </span>
                </td>
                <td className="font-metric px-2 py-1.5 text-right tabular-nums text-[#1F1F1F]">
                  {formatIdr(journal.totalDebit)}
                </td>
                <td className="font-metric px-2.5 py-1.5 text-right tabular-nums text-[#1F1F1F]">
                  {formatIdr(journal.totalCredit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {approval.decisionBy && !isPending && (
        <p className="text-[11px] leading-4 text-[#444746]">
          Diputuskan oleh{" "}
          <strong className="font-semibold text-[#1F1F1F]">
            {approval.decisionBy}
          </strong>
          {approval.decisionReason ? ` — "${approval.decisionReason}"` : ""}
        </p>
      )}

      {errorMsg && (
        <div
          role="alert"
          data-testid="chat-approval-error"
          className="flex items-start gap-1.5 rounded-lg border border-[#EA4335]/40 bg-[#FCE8E6] px-2.5 py-1.5 text-[11px] text-[#B3261E]"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isPending && showRejectForm && (
        <div className="flex flex-col gap-2 rounded-lg border border-[#F5C2C0] bg-[#FFFFFF] p-2.5">
          <label
            htmlFor={`reject-reason-${approval.id}`}
            className="text-[11px] font-semibold text-[#B3261E]"
          >
            Alasan penolakan (wajib)
          </label>
          <textarea
            id={`reject-reason-${approval.id}`}
            data-testid="chat-reject-reason-input"
            rows={2}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Contoh: Nominal nota belum sesuai dengan bukti transfer."
            className="w-full resize-none rounded-lg border border-[#747775] bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] text-[#1F1F1F] focus:border-[#B3261E] focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="chat-confirm-reject-button"
              disabled={busy}
              onClick={() => void handleDecision("REJECT")}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#B3261E] px-3 py-1.5 text-[12px] font-medium text-[#FFFFFF] hover:bg-[#8C1D18] disabled:opacity-60 lg:min-h-[36px] lg:flex-none"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Konfirmasi Tolak</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setShowRejectForm(false);
                setErrorMsg(null);
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#444746] hover:bg-[#F1F3F4] lg:min-h-[36px]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {isPending && !showRejectForm && (
          <>
            <button
              type="button"
              data-testid="chat-approve-button"
              disabled={busy}
              onClick={() => void handleDecision("APPROVE")}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#137333] px-3.5 py-1.5 text-[12px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#0F5A28] disabled:opacity-60 lg:min-h-[36px]"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isJournalType ? "Setujui & Posting" : "Setujui"}</span>
            </button>
            <button
              type="button"
              data-testid="chat-reject-button"
              disabled={busy}
              onClick={() => {
                setShowRejectForm(true);
                setErrorMsg(null);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#B3261E]/50 bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium text-[#B3261E] transition-colors hover:bg-[#FCE8E6] disabled:opacity-60 lg:min-h-[36px]"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tolak</span>
            </button>
          </>
        )}
        <Link
          href="/gerbang-persetujuan"
          data-testid="chat-open-approval-gate-link"
          className="inline-flex min-h-[48px] items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-[#0B57D0] hover:bg-[#E8F0FE] lg:min-h-[36px]"
        >
          <span>Buka di Gerbang Persetujuan</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
