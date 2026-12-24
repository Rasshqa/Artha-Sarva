"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { CalendarPlus, ChevronDown, Lock, Plus, X } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { useEntityWorkspace } from "@/components/entity-context";
import { ShimmerSkeleton, SPRING_SNAPPY } from "@/components/motion";
import { ChartOfAccountsSection } from "@/components/ledger/chart-of-accounts-section";
import { DraftJournalsPanel } from "@/components/ledger/draft-journals-panel";
import {
  ClosePeriodSheet,
  CorrectionJournalSheet,
  DraftJournalSheet,
  emptyLines,
  type LineDraftRow,
} from "@/components/ledger/journal-modals";
import {
  CreateAccountSheet,
  CreatePeriodSheet,
} from "@/components/ledger/period-account-modals";
import { PostedLedgerTable } from "@/components/ledger/posted-ledger-table";
import { PembukuanSwitcher } from "@/components/pembukuan-switcher";
import { StatusBadge } from "@/components/ui/status-badge";
import type { AccountCategory, JournalEntry } from "@/types/domain";

type DesktopTab = "BUKU_BESAR" | "DRAF";
type MobileSubTab = "TERPOSTING" | "DRAF" | "COA";

export default function JurnalBukuBesarPage() {
  const { context, activeEntityId, refreshContext, showNotice } =
    useEntityWorkspace();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [desktopTab, setDesktopTab] = useState<DesktopTab>("BUKU_BESAR");
  const [mobileSubTab, setMobileSubTab] = useState<MobileSubTab>("TERPOSTING");
  const [selectedCategory, setSelectedCategory] = useState<
    "ALL" | AccountCategory
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalErrorMsg, setModalErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Draft create/edit sheet state
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState("2026-12-20");
  const [description, setDescription] = useState("");
  const [rationale, setRationale] = useState("");
  const [lines, setLines] = useState<LineDraftRow[]>([]);

  // Correction sheet state
  const [correctionTarget, setCorrectionTarget] = useState<JournalEntry | null>(
    null,
  );
  const [corrDate, setCorrDate] = useState("2026-12-24");
  const [corrDescription, setCorrDescription] = useState("");
  const [corrRationale, setCorrRationale] = useState("");
  const [corrLines, setCorrLines] = useState<LineDraftRow[]>([]);

  // Tutup Buku sheet state
  const [showClosePeriod, setShowClosePeriod] = useState(false);
  const [closeRationale, setCloseRationale] = useState("");

  // Periode Akuntansi & Daftar Akun creation sheets + switcher
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [showCreatePeriod, setShowCreatePeriod] = useState(false);
  const [showCreateAccount, setShowCreateAccount] = useState(false);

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
      <div
        role="status"
        aria-label="Memuat Daftar Akun & Buku Besar..."
        className="mx-auto flex max-w-6xl flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-6"
      >
        <ShimmerSkeleton className="h-6 w-56" />
        <ShimmerSkeleton className="h-4 w-80 max-w-full" />
        <ShimmerSkeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  const { entity, accounts, periods } = context;
  const activePeriod =
    periods.find((p) => p.id === selectedPeriodId) ?? periods[0];
  const isPeriodOpen = activePeriod?.status === "TERBUKA";

  const postedEntries = entries.filter(
    (e) =>
      e.status === "POSTED" &&
      (!activePeriod || e.periodId === activePeriod.id),
  );
  const nonPostedEntries = entries.filter(
    (e) =>
      e.status !== "POSTED" &&
      (!activePeriod || e.periodId === activePeriod.id),
  );

  function openNewDraftForm() {
    setEditingDraftId(null);
    setEntryDate(activePeriod?.startDate ?? "2026-12-20");
    setDescription("");
    setRationale("");
    setLines(
      emptyLines(accounts[0]?.id ?? "", accounts[1]?.id ?? accounts[0]?.id ?? ""),
    );
    setModalErrorMsg(null);
    setShowDraftForm(true);
  }

  function openEditDraftForm(draft: JournalEntry) {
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
    setModalErrorMsg(null);
    setShowDraftForm(true);
  }

  function openCorrectionForm(entry: JournalEntry) {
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
    setModalErrorMsg(null);
  }

  async function handleSaveDraft(e: FormEvent) {
    e.preventDefault();
    if (!activePeriod) return;
    setSubmitting(true);
    setModalErrorMsg(null);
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
      setDesktopTab("DRAF");
      setMobileSubTab("DRAF");
      await fetchEntries();
      showNotice(
        editingDraftId
          ? "Draf Jurnal berhasil diperbarui."
          : "Draf Jurnal berhasil dibuat. Ajukan ke Gerbang Persetujuan untuk memposting ke Buku Besar.",
      );
    } catch (err) {
      setModalErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan Draf Jurnal",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDraft(journalId: string) {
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
  }

  async function handleSubmitForApproval(journalId: string) {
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
  }

  async function handleSubmitCorrection(e: FormEvent) {
    e.preventDefault();
    if (!correctionTarget || !activePeriod) return;
    setSubmitting(true);
    setModalErrorMsg(null);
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
      const correctedNumber = correctionTarget.entryNumber;
      setCorrectionTarget(null);
      await Promise.all([fetchEntries(), refreshContext()]);
      showNotice(
        `Jurnal Koreksi untuk ${correctedNumber} diajukan ke Gerbang Persetujuan.`,
      );
    } catch (err) {
      setModalErrorMsg(
        err instanceof Error ? err.message : "Gagal mengajukan Jurnal Koreksi",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitClosePeriod(e: FormEvent) {
    e.preventDefault();
    if (!activePeriod) return;
    setSubmitting(true);
    setModalErrorMsg(null);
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
      setModalErrorMsg(
        err instanceof Error ? err.message : "Gagal mengajukan Tutup Buku",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 pb-32 lg:gap-6 lg:pb-8">
      {/* Mobile Pembukuan Segmented Switcher (< 1024px) */}
      <PembukuanSwitcher />

      {/* Page Header & Period / Draft Actions */}
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.1px] text-[#1F1F1F] lg:text-[24px] lg:leading-8 lg:tracking-[-0.25px]">
            Jurnal &amp; Buku Besar
          </h1>
          <p className="text-[13px] leading-[18px] text-[#444746] lg:text-[14px] lg:leading-5">
            Catatan transaksi resmi {entity.name} yang diawasi Gerbang
            Persetujuan.
          </p>
        </div>

        {/* Single-instance Period Status & Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] px-4 py-2.5 lg:justify-end lg:border-0 lg:bg-transparent lg:p-0">
          {periods.length > 1 && (
            <div className="relative flex min-w-0 items-center">
              <label htmlFor="ledger-period-switcher" className="sr-only">
                Pilih Periode Akuntansi
              </label>
              <select
                id="ledger-period-switcher"
                data-testid="ledger-period-switcher"
                value={activePeriod?.id ?? ""}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="min-h-[48px] max-w-[200px] cursor-pointer appearance-none rounded-full border border-[#747775] bg-[#FFFFFF] pr-9 pl-4 text-[13px] font-medium text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[40px]"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.status === "TERBUKA" ? "Terbuka" : "Tutup Buku"})
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          )}

          <StatusBadge
            testId="period-status-badge"
            variant={isPeriodOpen ? "success" : "warning"}
            dot
            className="shrink-0"
          >
            {activePeriod?.label ?? "-"} &bull;{" "}
            {isPeriodOpen ? "Terbuka" : "Tutup Buku"}
          </StatusBadge>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreatePeriod(true)}
              data-testid="new-period-button"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[40px] lg:text-[14px]"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Periode Baru</span>
            </button>

            {isPeriodOpen && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setModalErrorMsg(null);
                    setShowClosePeriod(true);
                  }}
                  data-testid="request-close-period-button"
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:min-h-[40px] lg:text-[14px]"
                >
                  <Lock className="h-3.5 w-3.5 text-[#444746]" aria-hidden="true" />
                  <span>Ajukan Tutup Buku</span>
                </button>

                <button
                  type="button"
                  onClick={openNewDraftForm}
                  data-testid="new-draft-journal-button"
                  className="hidden min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] lg:inline-flex"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Buat Draf Jurnal</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-[#EA4335]/30 bg-[#FCE8E6] px-4 py-3 text-[13px] font-medium text-[#B3261E]"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Tutup pesan kesalahan"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#B3261E] hover:bg-[#B3261E]/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Desktop Material 3 Underline Tabs (>= 1024px) */}
      <div className="hidden overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF] lg:block">
        <div
          role="tablist"
          aria-label="Tab buku besar"
          className="flex items-center gap-8 px-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={desktopTab === "BUKU_BESAR"}
            onClick={() => setDesktopTab("BUKU_BESAR")}
            className={`relative py-3.5 text-[14px] font-medium leading-5 transition-colors duration-150 ease-out ${
              desktopTab === "BUKU_BESAR"
                ? "font-semibold text-[#0B57D0]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span>Buku Besar &amp; Daftar Akun</span>
            {desktopTab === "BUKU_BESAR" && (
              <motion.span
                layoutId="ledger-desktop-tab-underline"
                transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
                className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-[#0B57D0]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={desktopTab === "DRAF"}
            onClick={() => setDesktopTab("DRAF")}
            className={`relative py-3.5 text-[14px] font-medium leading-5 transition-colors duration-150 ease-out ${
              desktopTab === "DRAF"
                ? "font-semibold text-[#0B57D0]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span className="tabular-nums">
              Draf Jurnal ({nonPostedEntries.length})
            </span>
            {desktopTab === "DRAF" && (
              <motion.span
                layoutId="ledger-desktop-tab-underline"
                transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
                className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-sm bg-[#0B57D0]"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>

      {/* Mobile 3 Focused Sub-Tabs (< 1024px) */}
      <div
        role="tablist"
        aria-label="Bagian Jurnal dan Akun"
        className="flex w-full min-w-0 flex-wrap items-center gap-1.5 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileSubTab === "TERPOSTING"}
          onClick={() => setMobileSubTab("TERPOSTING")}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors duration-150 ease-out ${
            mobileSubTab === "TERPOSTING"
              ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
              : "border border-[#DADCE0] bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
          }`}
        >
          Jurnal Terposting
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileSubTab === "DRAF"}
          onClick={() => setMobileSubTab("DRAF")}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-[12px] font-medium whitespace-nowrap tabular-nums transition-colors duration-150 ease-out ${
            mobileSubTab === "DRAF"
              ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
              : "border border-[#DADCE0] bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
          }`}
        >
          Draf Jurnal ({nonPostedEntries.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobileSubTab === "COA"}
          onClick={() => setMobileSubTab("COA")}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-[12px] font-medium whitespace-nowrap tabular-nums transition-colors duration-150 ease-out ${
            mobileSubTab === "COA"
              ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
              : "border border-[#DADCE0] bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
          }`}
        >
          Daftar Akun ({accounts.length})
        </button>
      </div>

      {/* Section 1: Jurnal Terposting */}
      <PostedLedgerTable
        entries={postedEntries}
        loading={loadingEntries}
        isPeriodOpen={isPeriodOpen}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenCorrection={openCorrectionForm}
        className={`${
          mobileSubTab === "TERPOSTING" ? "flex" : "hidden"
        } ${desktopTab === "BUKU_BESAR" ? "lg:flex" : "lg:hidden"}`}
      />

      {/* Section 2: Draf Jurnal */}
      <DraftJournalsPanel
        entries={nonPostedEntries}
        isPeriodOpen={isPeriodOpen}
        submitting={submitting}
        onCreateNew={openNewDraftForm}
        onEditDraft={openEditDraftForm}
        onDeleteDraft={(id) => void handleDeleteDraft(id)}
        onSubmitApproval={(id) => void handleSubmitForApproval(id)}
        className={`${
          mobileSubTab === "DRAF" ? "flex" : "hidden"
        } ${desktopTab === "DRAF" ? "lg:flex" : "lg:hidden"}`}
      />

      {/* Section 3: Daftar Akun SAK EMKM */}
      <ChartOfAccountsSection
        accounts={accounts}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        onOpenCreateAccount={() => setShowCreateAccount(true)}
        className={`${
          mobileSubTab === "COA" ? "flex" : "hidden"
        } ${desktopTab === "BUKU_BESAR" ? "lg:flex" : "lg:hidden"}`}
      />

      {/* Mobile Extended Floating Action Button (hidden when period is closed) */}
      {isPeriodOpen && (
        <button
          type="button"
          onClick={openNewDraftForm}
          data-testid="mobile-new-draft-fab"
          className="m3-fab-shadow fixed right-3 bottom-[88px] z-30 inline-flex h-12 items-center gap-2 rounded-2xl bg-[#1A73E8] px-4 text-[13px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] lg:hidden"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          <span>Buat Draf</span>
        </button>
      )}

      {/* M3 Responsive Dialogs / Mobile Bottom Sheets */}
      <DraftJournalSheet
        open={showDraftForm}
        editingDraftId={editingDraftId}
        activePeriod={activePeriod}
        accounts={accounts}
        entryDate={entryDate}
        description={description}
        rationale={rationale}
        lines={lines}
        submitting={submitting}
        errorMsg={modalErrorMsg}
        onClose={() => {
          setShowDraftForm(false);
          setModalErrorMsg(null);
        }}
        onEntryDateChange={setEntryDate}
        onDescriptionChange={setDescription}
        onRationaleChange={setRationale}
        onLinesChange={setLines}
        onSubmit={handleSaveDraft}
      />

      <CorrectionJournalSheet
        target={correctionTarget}
        activePeriod={activePeriod}
        accounts={accounts}
        corrDate={corrDate}
        corrDescription={corrDescription}
        corrRationale={corrRationale}
        corrLines={corrLines}
        submitting={submitting}
        errorMsg={modalErrorMsg}
        onClose={() => {
          setCorrectionTarget(null);
          setModalErrorMsg(null);
        }}
        onDateChange={setCorrDate}
        onDescriptionChange={setCorrDescription}
        onRationaleChange={setCorrRationale}
        onLinesChange={setCorrLines}
        onSubmit={handleSubmitCorrection}
      />

      <ClosePeriodSheet
        open={showClosePeriod}
        activePeriod={activePeriod}
        rationale={closeRationale}
        submitting={submitting}
        errorMsg={modalErrorMsg}
        onClose={() => {
          setShowClosePeriod(false);
          setModalErrorMsg(null);
        }}
        onRationaleChange={setCloseRationale}
        onSubmit={handleSubmitClosePeriod}
      />

      <CreatePeriodSheet
        open={showCreatePeriod}
        entityId={activeEntityId}
        latestPeriod={periods[0]}
        onClose={() => setShowCreatePeriod(false)}
        onCreated={async (period) => {
          setShowCreatePeriod(false);
          setSelectedPeriodId(period.id);
          await refreshContext();
          showNotice(
            `Periode Akuntansi "${period.label}" berhasil dibuka dan dicatat di Jejak Audit.`,
          );
        }}
      />

      <CreateAccountSheet
        open={showCreateAccount}
        entityId={activeEntityId}
        onClose={() => setShowCreateAccount(false)}
        onCreated={async (account) => {
          setShowCreateAccount(false);
          await refreshContext();
          showNotice(
            `Akun ${account.code} — ${account.name} berhasil ditambahkan ke Daftar Akun dan dicatat di Jejak Audit.`,
          );
        }}
      />
    </div>
  );
}
