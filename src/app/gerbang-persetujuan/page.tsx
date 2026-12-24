"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  FileText,
  Lock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import { formatDateId, formatDateTimeId, formatIdr } from "@/lib/format";
import type { ApprovalRequest, ApprovalRequestType } from "@/types/domain";

const TYPE_LABELS: Record<ApprovalRequestType, string> = {
  POST_JOURNAL: "Posting Draf Jurnal ke Buku Besar",
  CORRECTION_JOURNAL: "Posting Jurnal Koreksi",
  CLOSE_PERIOD: "Tutup Buku Periode Akuntansi",
  FINALIZE_TAX_SUMMARY: "Finalisasi Ringkasan Pajak",
};

interface EditLineState {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

export default function GerbangPersetujuanPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<"PENDING" | "HISTORY">("PENDING");

  // Reject inline state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Edit & Approve inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editLines, setEditLines] = useState<EditLineState[]>([]);

  const fetchApprovals = useCallback(async () => {
    if (!activeEntityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/approvals`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat antrean persetujuan");
      }
      setRequests((data.requests as ApprovalRequest[]) ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat antrean persetujuan",
      );
    } finally {
      setLoading(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchApprovals();
  }, [fetchApprovals]);

  if (!context) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat Gerbang Persetujuan...
      </div>
    );
  }

  const pendingRequests = requests.filter((r) => r.status === "PENDING");
  const historyRequests = requests.filter((r) => r.status !== "PENDING");
  const visibleRequests = tab === "PENDING" ? pendingRequests : historyRequests;

  const startEditAndApprove = (req: ApprovalRequest) => {
    if (!req.journalEntry) return;
    setRejectingId(null);
    setEditingId(req.id);
    setEditDescription(req.journalEntry.description);
    setEditReason("");
    setEditLines(
      req.journalEntry.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.debit > 0 ? String(l.debit) : "",
        credit: l.credit > 0 ? String(l.credit) : "",
        memo: l.memo,
      })),
    );
  };

  const editTotalDebit = editLines.reduce(
    (sum, l) => sum + (Number(l.debit) || 0),
    0,
  );
  const editTotalCredit = editLines.reduce(
    (sum, l) => sum + (Number(l.credit) || 0),
    0,
  );
  const editBalanced =
    editTotalDebit > 0 &&
    Math.round(editTotalDebit * 100) === Math.round(editTotalCredit * 100);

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
          lines: editLines.map((l) => ({
            accountId: l.accountId,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
            memo: l.memo,
          })),
        };
      }

      const res = await fetch(
        `/api/entities/${activeEntityId}/approvals/${req.id}/decide`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses keputusan");
      }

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
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses keputusan",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Human-in-the-Loop (ADR-0001)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Gerbang Persetujuan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tinjau bukti, rincian Debit/Kredit, dan dampak sebelum menyetujui
            perubahan permanen untuk{" "}
            <strong className="text-slate-900">{context.entity.name}</strong>.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("PENDING")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === "PENDING"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Menunggu Persetujuan ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("HISTORY")}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === "HISTORY"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Riwayat Keputusan ({historyRequests.length})
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Memuat antrean Gerbang Persetujuan...
        </div>
      ) : visibleRequests.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            {tab === "PENDING"
              ? "Tidak Ada Pengajuan Tertunda"
              : "Belum Ada Riwayat Keputusan"}
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Posting Draf Jurnal ke Buku Besar, pembuatan Jurnal Koreksi, Tutup
            Buku Periode Akuntansi, dan finalisasi Ringkasan Pajak diblokir oleh
            backend sampai disetujui secara eksplisit di sini.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {visibleRequests.map((req) => (
            <article
              key={req.id}
              data-testid="approval-request-card"
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
                      {TYPE_LABELS[req.requestType]}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        req.status === "PENDING"
                          ? "bg-amber-100 text-amber-800"
                          : req.status === "REJECTED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {req.status === "PENDING"
                        ? "Menunggu Keputusan"
                        : req.status === "APPROVED"
                          ? "Disetujui"
                          : req.status === "EDITED_AND_APPROVED"
                            ? "Diubah & Disetujui"
                            : "Ditolak"}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {req.journalEntry
                      ? `${req.journalEntry.entryNumber} — ${req.journalEntry.description}`
                      : req.requestType === "FINALIZE_TAX_SUMMARY" && req.period
                        ? `Finalisasi Ringkasan Pajak Periode ${req.period.label}`
                        : req.period
                          ? `Tutup Buku Periode ${req.period.label}`
                          : req.rationale}
                  </p>
                  <p className="text-xs text-slate-500">
                    Diajukan oleh <strong>{req.requestedBy}</strong> pada{" "}
                    {formatDateTimeId(req.createdAt)}
                  </p>
                </div>

                {req.decidedAt && (
                  <div className="text-right text-xs text-slate-500">
                    <p>
                      Diputuskan oleh:{" "}
                      <strong className="text-slate-800">
                        {req.decisionBy}
                      </strong>
                    </p>
                    <p>{formatDateTimeId(req.decidedAt)}</p>
                  </div>
                )}
              </div>

              <div className="space-y-4 px-6 py-4">
                {/* Rationale & Linked Evidence */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs">
                    <p className="font-semibold uppercase tracking-wider text-slate-500">
                      Alasan / Rasional Pengajuan
                    </p>
                    <p className="mt-1 text-slate-800">
                      {req.rationale || "-"}
                    </p>
                    {req.decisionReason && (
                      <p className="mt-2 border-t border-slate-200 pt-2 text-slate-700">
                        <strong>Catatan Keputusan:</strong> {req.decisionReason}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-500">
                      <FileText className="h-3.5 w-3.5" />
                      Bukti &amp; Referensi Terkait
                    </p>
                    <ul className="mt-1.5 space-y-1 text-slate-700">
                      {req.evidenceSummary.length > 0 ? (
                        req.evidenceSummary.map((ev) => (
                          <li key={`${ev.label}-${ev.detail}`}>
                            <strong>{ev.label}:</strong> {ev.detail}
                          </li>
                        ))
                      ) : (
                        <li>Tidak ada lampiran bukti tambahan.</li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Journal lines preview */}
                {req.journalEntry && editingId !== req.id && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-4 py-2">Akun</th>
                          <th className="px-4 py-2">Memo</th>
                          <th className="px-4 py-2 text-right">Debit</th>
                          <th className="px-4 py-2 text-right">Kredit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {req.journalEntry.lines.map((line) => (
                          <tr key={line.id}>
                            <td className="px-4 py-2 font-medium text-slate-900">
                              <span className="font-mono text-slate-500 mr-2">
                                {line.accountCode}
                              </span>
                              {line.accountName}
                            </td>
                            <td className="px-4 py-2 text-slate-600">
                              {line.memo || "-"}
                            </td>
                            <td className="tabular-nums px-4 py-2 text-right font-medium">
                              {line.debit > 0 ? formatIdr(line.debit) : "-"}
                            </td>
                            <td className="tabular-nums px-4 py-2 text-right font-medium">
                              {line.credit > 0 ? formatIdr(line.credit) : "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                          <td colSpan={2} className="px-4 py-2 text-right">
                            Total ({formatDateId(req.journalEntry.entryDate)})
                          </td>
                          <td className="tabular-nums px-4 py-2 text-right">
                            {formatIdr(req.journalEntry.totalDebit)}
                          </td>
                          <td className="tabular-nums px-4 py-2 text-right">
                            {formatIdr(req.journalEntry.totalCredit)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {/* Period Close impact preview */}
                {req.requestType === "CLOSE_PERIOD" && req.period && (
                  <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-amber-700" />
                      <span>
                        Dampak: Status Periode{" "}
                        <strong>{req.period.label}</strong> berubah dari{" "}
                        <strong>Terbuka</strong> &rarr;{" "}
                        <strong>Tutup Buku (Terkunci)</strong>.
                      </span>
                    </div>
                  </div>
                )}

                {/* Inline Edit & Approve Editor */}
                {editingId === req.id && req.journalEntry && (
                  <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/50 p-4 text-xs">
                    <p className="font-semibold text-sky-950">
                      Ubah &amp; Setujui Jurnal sebelum diposting ke Buku Besar
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`edit-desc-${req.id}`}
                          className="block font-medium text-slate-700"
                        >
                          Deskripsi Jurnal
                        </label>
                        <input
                          id={`edit-desc-${req.id}`}
                          type="text"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-reason-${req.id}`}
                          className="block font-medium text-slate-700"
                        >
                          Catatan Penyesuaian (Jejak Audit)
                        </label>
                        <input
                          id={`edit-reason-${req.id}`}
                          type="text"
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          placeholder="Contoh: Penyesuaian nominal sesuai bukti asli"
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-1.5">Akun</th>
                            <th className="px-3 py-1.5 w-32">Debit</th>
                            <th className="px-3 py-1.5 w-32">Kredit</th>
                            <th className="px-3 py-1.5">Memo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {editLines.map((line, idx) => (
                            <tr key={`${line.accountId}-${idx}`}>
                              <td className="px-3 py-1.5">
                                <select
                                  value={line.accountId}
                                  onChange={(e) =>
                                    setEditLines((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, accountId: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1"
                                >
                                  {context.accounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.code} — {acc.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  value={line.debit}
                                  onChange={(e) =>
                                    setEditLines((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              debit: e.target.value,
                                              credit: e.target.value
                                                ? ""
                                                : item.credit,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="tabular-nums w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  value={line.credit}
                                  onChange={(e) =>
                                    setEditLines((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              credit: e.target.value,
                                              debit: e.target.value
                                                ? ""
                                                : item.debit,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="tabular-nums w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="text"
                                  value={line.memo}
                                  onChange={(e) =>
                                    setEditLines((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, memo: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="w-full rounded border border-slate-300 px-2 py-1"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular-nums">
                        Debit: <strong>{formatIdr(editTotalDebit)}</strong>{" "}
                        &bull; Kredit:{" "}
                        <strong>{formatIdr(editTotalCredit)}</strong>{" "}
                        {editBalanced ? "(Seimbang)" : "(Belum Seimbang)"}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id || !editBalanced}
                          onClick={() =>
                            void executeDecision(req, "EDIT_AND_APPROVE")
                          }
                          className="rounded-lg bg-sky-700 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                        >
                          Simpan &amp; Setujui Posting
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inline Reject Form */}
                {rejectingId === req.id && (
                  <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/70 p-4 text-xs">
                    <label
                      htmlFor={`reject-reason-${req.id}`}
                      className="block font-semibold text-rose-950"
                    >
                      Alasan Penolakan (wajib dicatat di Jejak Audit)
                    </label>
                    <input
                      id={`reject-reason-${req.id}`}
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Contoh: Klasifikasi akun beban tidak sesuai bukti nota"
                      className="w-full rounded-md border border-rose-300 bg-white px-3 py-1.5 text-slate-900"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={
                          busyId === req.id || rejectReason.trim().length < 3
                        }
                        onClick={() => void executeDecision(req, "REJECT")}
                        data-testid="confirm-reject-button"
                        className="rounded-lg bg-rose-700 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                      >
                        Konfirmasi Tolak
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Buttons for PENDING requests */}
                {req.status === "PENDING" &&
                  editingId !== req.id &&
                  rejectingId !== req.id && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => {
                          setEditingId(null);
                          setRejectingId(req.id);
                          setRejectReason("");
                        }}
                        data-testid="reject-approval-button"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Tolak
                      </button>

                      {req.journalEntry && (
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => startEditAndApprove(req)}
                          data-testid="edit-approve-button"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Ubah &amp; Setujui
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void executeDecision(req, "APPROVE")}
                        data-testid="approve-button"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui
                      </button>
                    </div>
                  )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
