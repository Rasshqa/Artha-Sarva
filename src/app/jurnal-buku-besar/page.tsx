"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import { formatDateId, formatIdr } from "@/lib/format";
import type { AccountCategory, JournalEntry } from "@/types/domain";

const CATEGORY_TABS: Array<{ key: "ALL" | AccountCategory; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "ASET", label: "Aset" },
  { key: "LIABILITAS", label: "Liabilitas" },
  { key: "EKUITAS", label: "Ekuitas" },
  { key: "PENDAPATAN", label: "Pendapatan" },
  { key: "BEBAN", label: "Beban" },
];

type WorkspaceTab = "BUKU_BESAR" | "DRAF";

interface LineDraftRow {
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

function emptyLines(firstAccountId: string, secondAccountId: string): LineDraftRow[] {
  return [
    { accountId: firstAccountId, debit: "", credit: "", memo: "" },
    { accountId: secondAccountId, debit: "", credit: "", memo: "" },
  ];
}

export default function JurnalBukuBesarPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("BUKU_BESAR");
  const [selectedCategory, setSelectedCategory] = useState<
    "ALL" | AccountCategory
  >("ALL");

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Draft create/edit form state
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState("2026-12-20");
  const [description, setDescription] = useState("");
  const [rationale, setRationale] = useState("");
  const [lines, setLines] = useState<LineDraftRow[]>([]);

  // Correction modal state
  const [correctionTarget, setCorrectionTarget] = useState<JournalEntry | null>(
    null,
  );
  const [corrDate, setCorrDate] = useState("2026-12-24");
  const [corrDescription, setCorrDescription] = useState("");
  const [corrRationale, setCorrRationale] = useState("");
  const [corrLines, setCorrLines] = useState<LineDraftRow[]>([]);

  // Tutup Buku modal state
  const [showClosePeriod, setShowClosePeriod] = useState(false);
  const [closeRationale, setCloseRationale] = useState("");

  const fetchEntries = useCallback(async () => {
    if (!activeEntityId) return;
    setLoadingEntries(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/journals`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat jurnal");
      }
      setEntries((data.entries as JournalEntry[]) ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat jurnal");
    } finally {
      setLoadingEntries(false);
    }
  }, [activeEntityId]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  if (!context) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat Daftar Akun &amp; Buku Besar...
      </div>
    );
  }

  const { entity, accounts, periods } = context;
  const activePeriod = periods[0];
  const isPeriodOpen = activePeriod?.status === "TERBUKA";

  const postedEntries = entries.filter((e) => e.status === "POSTED");
  const nonPostedEntries = entries.filter((e) => e.status !== "POSTED");

  const filteredAccounts =
    selectedCategory === "ALL"
      ? accounts
      : accounts.filter((a) => a.category === selectedCategory);

  const openNewDraftForm = () => {
    setEditingDraftId(null);
    setEntryDate(activePeriod?.startDate ?? "2026-12-20");
    setDescription("");
    setRationale("");
    setLines(
      emptyLines(accounts[0]?.id ?? "", accounts[1]?.id ?? accounts[0]?.id ?? ""),
    );
    setErrorMsg(null);
    setShowDraftForm(true);
    setActiveTab("DRAF");
  };

  const openEditDraftForm = (draft: JournalEntry) => {
    setEditingDraftId(draft.id);
    setEntryDate(draft.entryDate);
    setDescription(draft.description);
    setRationale(draft.rationale);
    setLines(
      draft.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.debit > 0 ? String(l.debit) : "",
        credit: l.credit > 0 ? String(l.credit) : "",
        memo: l.memo,
      })),
    );
    setErrorMsg(null);
    setShowDraftForm(true);
    setActiveTab("DRAF");
  };

  const openCorrectionForm = (entry: JournalEntry) => {
    setCorrectionTarget(entry);
    setCorrDate(activePeriod?.endDate ?? "2026-12-28");
    setCorrDescription(`Jurnal Koreksi atas ${entry.entryNumber}`);
    setCorrRationale("");
    setCorrLines(
      entry.lines.map((l) => ({
        accountId: l.accountId,
        debit: l.credit > 0 ? String(l.credit) : "",
        credit: l.debit > 0 ? String(l.debit) : "",
        memo: `Pembalikan ${entry.entryNumber}`,
      })),
    );
    setErrorMsg(null);
  };

  const draftTotalDebit = lines.reduce(
    (sum, l) => sum + (Number(l.debit) || 0),
    0,
  );
  const draftTotalCredit = lines.reduce(
    (sum, l) => sum + (Number(l.credit) || 0),
    0,
  );
  const draftBalanced =
    draftTotalDebit > 0 &&
    Math.round(draftTotalDebit * 100) === Math.round(draftTotalCredit * 100);

  const corrTotalDebit = corrLines.reduce(
    (sum, l) => sum + (Number(l.debit) || 0),
    0,
  );
  const corrTotalCredit = corrLines.reduce(
    (sum, l) => sum + (Number(l.credit) || 0),
    0,
  );
  const corrBalanced =
    corrTotalDebit > 0 &&
    Math.round(corrTotalDebit * 100) === Math.round(corrTotalCredit * 100);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeriod) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload = {
        periodId: activePeriod.id,
        entryDate,
        description,
        rationale,
        lines: lines.map((l) => ({
          accountId: l.accountId,
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          memo: l.memo,
        })),
      };

      const url = editingDraftId
        ? `/api/entities/${activeEntityId}/journals/${editingDraftId}`
        : `/api/entities/${activeEntityId}/journals`;
      const method = editingDraftId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan Draf Jurnal");
      }

      setShowDraftForm(false);
      setEditingDraftId(null);
      await fetchEntries();
      showNotice(
        editingDraftId
          ? "Draf Jurnal berhasil diperbarui."
          : "Draf Jurnal berhasil dibuat. Ajukan ke Gerbang Persetujuan untuk memposting ke Buku Besar.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan Draf Jurnal",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDraft = async (journalId: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/journals/${journalId}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus Draf Jurnal");
      }
      await fetchEntries();
      showNotice("Draf Jurnal berhasil dihapus.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghapus Draf Jurnal",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForApproval = async (journalId: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/journals/${journalId}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestedBy: "Akuntan" }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "Gagal mengajukan ke Gerbang Persetujuan",
        );
      }
      await Promise.all([fetchEntries(), refreshContext()]);
      showNotice(
        "Draf Jurnal berhasil diajukan ke Gerbang Persetujuan. Tinjau dan setujui untuk memposting ke Buku Besar.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengajukan ke Gerbang Persetujuan",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTarget || !activePeriod) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/journals/${correctionTarget.id}/correction`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            periodId: activePeriod.id,
            entryDate: corrDate,
            description: corrDescription,
            rationale: corrRationale,
            requestedBy: "Akuntan",
            lines: corrLines.map((l) => ({
              accountId: l.accountId,
              debit: Number(l.debit) || 0,
              credit: Number(l.credit) || 0,
              memo: l.memo,
            })),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengajukan Jurnal Koreksi");
      }
      setCorrectionTarget(null);
      await Promise.all([fetchEntries(), refreshContext()]);
      showNotice(
        `Jurnal Koreksi untuk ${correctionTarget.entryNumber} diajukan ke Gerbang Persetujuan.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengajukan Jurnal Koreksi",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClosePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeriod) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/entities/${activeEntityId}/periods/${activePeriod.id}/close-request`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestedBy: "Akuntan",
            rationale: closeRationale,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengajukan Tutup Buku");
      }
      setShowClosePeriod(false);
      setCloseRationale("");
      await refreshContext();
      showNotice(
        `Pengajuan Tutup Buku periode ${activePeriod.label} dikirim ke Gerbang Persetujuan.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengajukan Tutup Buku",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Buku Besar Permanen &amp; Draf Jurnal
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Jurnal &amp; Buku Besar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pencatatan berpasangan (Debit = Kredit) untuk{" "}
            <strong className="text-slate-900">{entity.name}</strong>. Seluruh
            posting ke Buku Besar wajib melalui Gerbang Persetujuan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs">
            <CalendarClock className="h-4 w-4 text-emerald-700" />
            <span className="text-slate-500">Periode:</span>
            <strong className="text-slate-900">
              {activePeriod?.label ?? "-"}
            </strong>
            <span
              data-testid="period-status-badge"
              className={`rounded-full px-2 py-0.5 font-semibold ${
                isPeriodOpen
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {isPeriodOpen ? "Terbuka" : "Tutup Buku"}
            </span>
          </div>

          {isPeriodOpen && (
            <>
              <button
                type="button"
                onClick={openNewDraftForm}
                data-testid="new-draft-journal-button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat Draf Jurnal
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setShowClosePeriod(true);
                }}
                data-testid="request-close-period-button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Lock className="h-3.5 w-3.5" />
                Ajukan Tutup Buku
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="ml-4 text-rose-700 hover:text-rose-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Tutup Buku Modal/Panel */}
      {showClosePeriod && activePeriod && (
        <form
          onSubmit={handleSubmitClosePeriod}
          data-testid="close-period-form"
          className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-950">
              <Lock className="h-4 w-4" />
              Ajukan Tutup Buku Periode {activePeriod.label}
            </h2>
            <button
              type="button"
              onClick={() => setShowClosePeriod(false)}
              className="text-amber-800 hover:text-amber-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-amber-900">
            Setelah disetujui di Gerbang Persetujuan, periode ini akan dikunci
            secara permanen sehingga tidak ada Jurnal Terposting baru yang dapat
            dimasukkan.
          </p>
          <div>
            <label
              htmlFor="close-period-rationale"
              className="block text-xs font-medium text-amber-950"
            >
              Alasan / Catatan Tutup Buku (wajib)
            </label>
            <input
              id="close-period-rationale"
              type="text"
              required
              minLength={5}
              value={closeRationale}
              onChange={(e) => setCloseRationale(e.target.value)}
              placeholder="Contoh: Seluruh transaksi & rekonsiliasi Desember 2026 selesai diverifikasi"
              className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowClosePeriod(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              Kirim ke Gerbang Persetujuan
            </button>
          </div>
        </form>
      )}

      {/* Create / Edit Draf Jurnal Form */}
      {showDraftForm && (
        <form
          onSubmit={handleSaveDraft}
          data-testid="draft-journal-form"
          className="rounded-xl border border-emerald-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              {editingDraftId ? "Ubah Draf Jurnal" : "Buat Draf Jurnal Baru"}
            </h2>
            <button
              type="button"
              onClick={() => setShowDraftForm(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="draft-entry-date"
                className="block text-xs font-medium text-slate-700"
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
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="draft-description"
                className="block text-xs font-medium text-slate-700"
              >
                Deskripsi Transaksi
              </label>
              <input
                id="draft-description"
                type="text"
                required
                minLength={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Pembelian perlengkapan kemasan kedai"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="draft-rationale"
              className="block text-xs font-medium text-slate-700"
            >
              Catatan / Dasar Pencatatan
            </label>
            <input
              id="draft-rationale"
              type="text"
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Opsional: nomor nota, bukti transfer, atau keterangan audit"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Baris Debit &amp; Kredit
              </span>
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      accountId: accounts[0]?.id ?? "",
                      debit: "",
                      credit: "",
                      memo: "",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" />
                Tambah Baris
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Akun (Daftar Akun)</th>
                    <th className="px-3 py-2 w-36">Debit (Rp)</th>
                    <th className="px-3 py-2 w-36">Kredit (Rp)</th>
                    <th className="px-3 py-2">Memo</th>
                    <th className="px-2 py-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((row, idx) => (
                    <tr key={`draft-line-${row.accountId}-${idx}`}>
                      <td className="px-3 py-2">
                        <select
                          value={row.accountId}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, accountId: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} — {acc.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.debit}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      debit: e.target.value,
                                      credit: e.target.value ? "" : item.credit,
                                    }
                                  : item,
                              ),
                            )
                          }
                          placeholder="0"
                          className="tabular-nums w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.credit}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      credit: e.target.value,
                                      debit: e.target.value ? "" : item.debit,
                                    }
                                  : item,
                              ),
                            )
                          }
                          placeholder="0"
                          className="tabular-nums w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.memo}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, memo: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          placeholder="Keterangan baris"
                          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        {lines.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Hapus baris"
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-4 tabular-nums">
                <span>
                  Total Debit:{" "}
                  <strong className="text-slate-900">
                    {formatIdr(draftTotalDebit)}
                  </strong>
                </span>
                <span>
                  Total Kredit:{" "}
                  <strong className="text-slate-900">
                    {formatIdr(draftTotalCredit)}
                  </strong>
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  draftBalanced
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {draftBalanced ? "Seimbang (Debit = Kredit)" : "Belum Seimbang"}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDraftForm(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !draftBalanced}
              data-testid="save-draft-journal-button"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {editingDraftId ? "Simpan Perubahan Draf" : "Simpan Draf Jurnal"}
            </button>
          </div>
        </form>
      )}

      {/* Jurnal Koreksi Modal/Panel */}
      {correctionTarget && (
        <form
          onSubmit={handleSubmitCorrection}
          data-testid="correction-journal-form"
          className="rounded-xl border border-sky-200 bg-sky-50/50 p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-sky-200/70 pb-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <RotateCcw className="h-4 w-4 text-sky-700" />
                Ajukan Jurnal Koreksi atas {correctionTarget.entryNumber}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Jurnal Terposting tidak pernah diubah atau dihapus. Jurnal
                Koreksi baru akan diajukan melalui Gerbang Persetujuan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCorrectionTarget(null)}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="corr-date"
                className="block text-xs font-medium text-slate-700"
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
                onChange={(e) => setCorrDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="corr-description"
                className="block text-xs font-medium text-slate-700"
              >
                Deskripsi Jurnal Koreksi
              </label>
              <input
                id="corr-description"
                type="text"
                required
                minLength={3}
                value={corrDescription}
                onChange={(e) => setCorrDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="corr-rationale"
              className="block text-xs font-medium text-slate-700"
            >
              Alasan Koreksi (wajib dicatat di Jejak Audit)
            </label>
            <input
              id="corr-rationale"
              type="text"
              required
              minLength={5}
              value={corrRationale}
              onChange={(e) => setCorrRationale(e.target.value)}
              placeholder="Contoh: Pembalikan klasifikasi akun sesuai faktur revisi pemasok"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Akun</th>
                  <th className="px-3 py-2 w-36">Debit (Rp)</th>
                  <th className="px-3 py-2 w-36">Kredit (Rp)</th>
                  <th className="px-3 py-2">Memo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {corrLines.map((row, idx) => (
                  <tr key={`corr-line-${row.accountId}-${idx}`}>
                    <td className="px-3 py-2">
                      <select
                        value={row.accountId}
                        onChange={(e) =>
                          setCorrLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, accountId: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.code} — {acc.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        value={row.debit}
                        onChange={(e) =>
                          setCorrLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    debit: e.target.value,
                                    credit: e.target.value ? "" : item.credit,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="tabular-nums w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        value={row.credit}
                        onChange={(e) =>
                          setCorrLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    credit: e.target.value,
                                    debit: e.target.value ? "" : item.debit,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="tabular-nums w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={row.memo}
                        onChange={(e) =>
                          setCorrLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, memo: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="tabular-nums text-slate-700">
              Debit: <strong>{formatIdr(corrTotalDebit)}</strong> &bull; Kredit:{" "}
              <strong>{formatIdr(corrTotalCredit)}</strong>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCorrectionTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || !corrBalanced}
                className="rounded-lg bg-sky-700 px-4 py-1.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
              >
                Ajukan Jurnal Koreksi
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("BUKU_BESAR")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "BUKU_BESAR"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Buku Besar ({postedEntries.length} Jurnal Terposting)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("DRAF")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "DRAF"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Draf Jurnal &amp; Pengajuan ({nonPostedEntries.length})
        </button>
      </div>

      {/* Tab 1: Buku Besar (Jurnal Terposting) */}
      {activeTab === "BUKU_BESAR" && (
        <section className="space-y-4" data-testid="posted-ledger-section">
          {loadingEntries ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Memuat Buku Besar...
            </div>
          ) : postedEntries.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Belum ada Jurnal Terposting pada Entitas ini. Buat Draf Jurnal dan
              setujui melalui Gerbang Persetujuan.
            </div>
          ) : (
            postedEntries.map((entry) => (
              <article
                key={entry.id}
                data-testid="posted-journal-card"
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {entry.entryNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Jurnal Terposting (Permanen)
                      </span>
                      {entry.reversesEntryNumber && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                          Jurnal Koreksi atas {entry.reversesEntryNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {entry.description}
                    </p>
                    <p className="text-xs text-slate-500">
                      Tanggal: {formatDateId(entry.entryDate)} &bull; Diposting
                      oleh: {entry.postedBy ?? "Sistem"}
                    </p>
                  </div>

                  {isPeriodOpen && (
                    <button
                      type="button"
                      onClick={() => openCorrectionForm(entry)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ajukan Jurnal Koreksi
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="px-5 py-2">Akun</th>
                        <th className="px-5 py-2">Memo</th>
                        <th className="px-5 py-2 text-right">Debit</th>
                        <th className="px-5 py-2 text-right">Kredit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {entry.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-5 py-2 font-medium text-slate-900">
                            <span className="font-mono text-slate-500 mr-2">
                              {line.accountCode}
                            </span>
                            {line.accountName}
                          </td>
                          <td className="px-5 py-2 text-slate-600">
                            {line.memo || "-"}
                          </td>
                          <td className="tabular-nums px-5 py-2 text-right font-medium text-slate-900">
                            {line.debit > 0 ? formatIdr(line.debit) : "-"}
                          </td>
                          <td className="tabular-nums px-5 py-2 text-right font-medium text-slate-900">
                            {line.credit > 0 ? formatIdr(line.credit) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 bg-slate-50/50 font-semibold text-slate-900">
                        <td colSpan={2} className="px-5 py-2 text-right">
                          Total Seimbang
                        </td>
                        <td className="tabular-nums px-5 py-2 text-right">
                          {formatIdr(entry.totalDebit)}
                        </td>
                        <td className="tabular-nums px-5 py-2 text-right">
                          {formatIdr(entry.totalCredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Tab 2: Draf Jurnal & Pengajuan */}
      {activeTab === "DRAF" && (
        <section className="space-y-4" data-testid="draft-journals-section">
          {nonPostedEntries.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Belum ada Draf Jurnal. Klik{" "}
              <strong>Buat Draf Jurnal</strong> untuk menyusun entri baru.
            </div>
          ) : (
            nonPostedEntries.map((entry) => (
              <article
                key={entry.id}
                data-testid="draft-journal-card"
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {entry.entryNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          entry.status === "DRAFT"
                            ? "bg-slate-200 text-slate-800"
                            : entry.status === "PENDING_APPROVAL"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {entry.status === "DRAFT"
                          ? "Draf Jurnal"
                          : entry.status === "PENDING_APPROVAL"
                            ? "Menunggu Gerbang Persetujuan"
                            : "Ditolak"}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {entry.description}
                    </p>
                    <p className="text-xs text-slate-500">
                      Tanggal: {formatDateId(entry.entryDate)} &bull; Total:{" "}
                      {formatIdr(entry.totalDebit)}
                    </p>
                  </div>

                  {entry.status === "DRAFT" && isPeriodOpen && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditDraftForm(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3 w-3" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDeleteDraft(entry.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSubmitForApproval(entry.id)}
                        data-testid="submit-draft-approval-button"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Send className="h-3 w-3" />
                        Ajukan ke Gerbang Persetujuan
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {entry.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-5 py-2 font-medium text-slate-900">
                            <span className="font-mono text-slate-500 mr-2">
                              {line.accountCode}
                            </span>
                            {line.accountName}
                          </td>
                          <td className="px-5 py-2 text-slate-600">
                            {line.memo || "-"}
                          </td>
                          <td className="tabular-nums px-5 py-2 text-right">
                            {line.debit > 0 ? formatIdr(line.debit) : "-"}
                          </td>
                          <td className="tabular-nums px-5 py-2 text-right">
                            {line.credit > 0 ? formatIdr(line.credit) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Daftar Akun SAK EMKM (selalu tampil di bawah Buku Besar / Draf) */}
      <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Daftar Akun SAK EMKM ({filteredAccounts.length})
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSelectedCategory(tab.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedCategory === tab.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table
              data-testid="coa-table"
              className="w-full border-collapse text-left text-sm"
            >
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Kode</th>
                  <th className="px-6 py-3">Nama Akun</th>
                  <th className="px-6 py-3">Kategori</th>
                  <th className="px-6 py-3">Saldo Normal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-slate-50/70">
                    <td className="tabular-nums px-6 py-3 font-mono text-xs font-semibold text-slate-900">
                      {acc.code}
                    </td>
                    <td className="px-6 py-3 font-medium text-slate-900">
                      {acc.name}
                      {acc.isCashOrBank && (
                        <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Kas/Bank
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600">
                      {acc.category}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600">
                      {acc.normalBalance === "DEBIT" ? "Debit" : "Kredit"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
        </div>
      </section>
    </div>
  );
}
