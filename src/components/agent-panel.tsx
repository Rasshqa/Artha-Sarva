"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  MessageSquare,
  Play,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useArvaOptional } from "@/components/arva";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { CONVERSATION_UPDATED_EVENT } from "@/components/chat";
import { AgentPipelineVisualizer, SPRING_GENTLE } from "@/components/motion";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { formatDateTimeId } from "@/lib/format";
import type {
  AgentConversationSummary,
  AgentRun,
  AgentRunTriggerMode,
  AgentStreamEvent,
  AgentToolCategory,
} from "@/types/domain";

interface LiveStep {
  stepIndex: number;
  toolName: string;
  toolCategory: AgentToolCategory;
  status: "RUNNING" | "SUCCESS" | "ERROR";
  outcomeSummary: string;
  durationMs: number;
}

const COMMAND_CHIPS = [
  "Proses semua nota, rekonsiliasi BCA, deteksi Anomali & buat Draf Jurnal.",
  "Hitung Ringkasan Pajak PP 55/2022 dan cari sitasi regulasi.",
  "Ajukan Tutup Buku periode aktif ke Gerbang Persetujuan.",
];

const RUN_STATUS_META: Record<
  AgentRun["status"],
  { label: string; variant: StatusBadgeVariant }
> = {
  RUNNING: {
    label: "Sedang Berjalan",
    variant: "info",
  },
  AWAITING_APPROVAL: {
    label: "Menunggu Gerbang Persetujuan",
    variant: "warning",
  },
  COMPLETED: {
    label: "Selesai",
    variant: "success",
  },
  FAILED: {
    label: "Gagal",
    variant: "error",
  },
};

function formatAdapterModeLabel(params: {
  adapterMode: "LIVE" | "STUB";
  modelId?: string | null;
  fallbackUsed?: boolean;
}): { label: string; variant: StatusBadgeVariant; testId: string } {
  if (params.adapterMode === "LIVE") {
    const model = params.modelId?.trim();
    const label =
      model === "gemini-2.5-flash"
        ? "Gemini 2.5 Flash Live"
        : model === "gemini-2.5-pro"
          ? "Gemini 2.5 Pro Live"
          : model
            ? `Live: ${model}`
            : "Gemini Live";
    return { label, variant: "info", testId: "agent-mode-badge" };
  }
  if (params.fallbackUsed) {
    return {
      label: "Fallback Deterministik",
      variant: "warning",
      testId: "agent-fallback-badge",
    };
  }
  return {
    label: "Stub Deterministik",
    variant: "neutral",
    testId: "agent-mode-badge",
  };
}

export function AgentPanel({
  entityId,
  entityName,
  onRunFinished,
}: {
  entityId: string;
  entityName: string;
  onRunFinished: () => Promise<void> | void;
}) {
  const arva = useArvaOptional();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [command, setCommand] = useState("");
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [latestThread, setLatestThread] = useState<AgentConversationSummary | null>(null);

  const [liveMode, setLiveMode] = useState<"LIVE" | "STUB" | null>(null);
  const [liveModelId, setLiveModelId] = useState<string | null>(null);
  const [liveFallbackUsed, setLiveFallbackUsed] = useState<boolean>(false);
  const [liveFallbackReason, setLiveFallbackReason] = useState<string | null>(
    null,
  );
  const [liveInstruction, setLiveInstruction] = useState<string>("");
  const [livePlan, setLivePlan] = useState<string[]>([]);
  const [liveSteps, setLiveSteps] = useState<LiveStep[]>([]);
  const [liveApprovalIds, setLiveApprovalIds] = useState<string[]>([]);
  const [liveSummary, setLiveSummary] = useState<string>("");

  const fetchRuns = useCallback(async () => {
    if (!entityId) return;
    try {
      const res = await fetch(`/api/entities/${entityId}/agent/runs?limit=10`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const fetched = (data.runs as AgentRun[]) ?? [];
      setRuns(fetched);
      setSelectedRunId((prev) =>
        prev && fetched.some((r) => r.id === prev) ? prev : (fetched[0]?.id ?? null),
      );
    } catch {
      // Non-blocking history load
    }
  }, [entityId]);

  const fetchLatestThread = useCallback(async () => {
    if (!entityId) return;
    try {
      const res = await fetch(`/api/entities/${entityId}/conversations?limit=1`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        conversations?: AgentConversationSummary[];
      };
      setLatestThread(data.conversations?.[0] ?? null);
    } catch {
      // Non-blocking thread preview load
    }
  }, [entityId]);

  useEffect(() => {
    setRuns([]);
    setSelectedRunId(null);
    setLatestThread(null);
    setLiveSteps([]);
    setLivePlan([]);
    setLiveApprovalIds([]);
    setLiveSummary("");
    setLiveInstruction("");
    setLiveModelId(null);
    setLiveFallbackUsed(false);
    setLiveFallbackReason(null);
    setErrorMsg(null);
    void fetchRuns();
    void fetchLatestThread();
  }, [fetchRuns, fetchLatestThread]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ entityId?: string }>).detail;
      if (detail?.entityId === entityId) {
        void fetchLatestThread();
        void fetchRuns();
      }
    };
    window.addEventListener(CONVERSATION_UPDATED_EVENT, handler);
    return () => window.removeEventListener(CONVERSATION_UPDATED_EVENT, handler);
  }, [entityId, fetchLatestThread, fetchRuns]);

  const executeAgent = async (
    triggerMode: AgentRunTriggerMode,
    instruction: string,
  ) => {
    setRunning(true);
    arva?.setActivityState("processing");
    setErrorMsg(null);
    setLivePlan([]);
    setLiveSteps([]);
    setLiveApprovalIds([]);
    setLiveSummary("");
    setLiveInstruction(instruction);
    setLiveMode(null);
    setLiveModelId(null);
    setLiveFallbackUsed(false);
    setLiveFallbackReason(null);

    try {
      const res = await fetch(`/api/entities/${entityId}/agent/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          triggerMode,
          instruction,
          stream: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Gagal menjalankan Agen Pembukuan");
      }

      if (!res.body) {
        throw new Error("Stream respons Agen Pembukuan tidak tersedia");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const completedRunRef: { current: AgentRun | null } = { current: null };

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        const event = JSON.parse(line) as AgentStreamEvent;

        if (event.type === "run_started") {
          setLiveMode(event.adapterMode);
          setLiveModelId(event.modelId ?? null);
          setLiveInstruction(event.instruction);
        } else if (event.type === "fallback_activated") {
          setLiveMode("STUB");
          setLiveFallbackUsed(true);
          setLiveFallbackReason(event.reason);
        } else if (event.type === "plan") {
          setLivePlan(event.steps);
        } else if (event.type === "tool_call_start") {
          const toolName = event.toolName;
          if (
            toolName.includes("report") ||
            toolName.includes("statement") ||
            toolName.includes("tax")
          ) {
            arva?.setActivityState("report_processing");
          } else if (
            toolName.includes("anomal") ||
            toolName.includes("reconcile") ||
            toolName.includes("duplicate")
          ) {
            arva?.setActivityState("analyzing");
          } else if (toolName.includes("extract") || toolName.includes("parse")) {
            arva?.setActivityState("understanding");
          } else if (event.toolCategory === "HITL_GATED") {
            arva?.setActivityState("validating");
          } else {
            arva?.setActivityState("processing");
          }
          setLiveSteps((prev) => [
            ...prev,
            {
              stepIndex: event.stepIndex,
              toolName: event.toolName,
              toolCategory: event.toolCategory,
              status: "RUNNING",
              outcomeSummary: "Menjalankan langkah...",
              durationMs: 0,
            },
          ]);
        } else if (event.type === "tool_call_result") {
          const tc = event.toolCall;
          setLiveSteps((prev) => {
            const exists = prev.some((s) => s.stepIndex === tc.stepIndex);
            const nextStep: LiveStep = {
              stepIndex: tc.stepIndex,
              toolName: tc.toolName,
              toolCategory: tc.toolCategory,
              status: tc.status,
              outcomeSummary: tc.outcomeSummary,
              durationMs: tc.durationMs,
            };
            return exists
              ? prev.map((s) => (s.stepIndex === tc.stepIndex ? nextStep : s))
              : [...prev, nextStep];
          });
        } else if (event.type === "approval_pause") {
          setLiveApprovalIds(event.pendingApprovalIds);
        } else if (event.type === "run_completed") {
          completedRunRef.current = event.run;
          setLiveSummary(event.run.summary);
          setLiveApprovalIds(event.run.pendingApprovalIds);
          setSelectedRunId(event.run.id);
          if (event.run.pendingApprovalIds.length > 0) {
            arva?.setActivityState(null);
          } else if (event.run.status === "FAILED") {
            arva?.triggerReaction("alert", { durationMs: 4000 });
          } else {
            arva?.triggerReaction("success", { durationMs: 4000 });
          }
        } else if (event.type === "run_error") {
          arva?.triggerReaction("alert", { durationMs: 4000 });
          setErrorMsg(event.error);
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const rawLine of buffer.split("\n")) {
          processLine(rawLine);
        }
      }

      const finishedRun = completedRunRef.current;
      if (finishedRun) {
        setRuns((prev) => [
          finishedRun,
          ...prev.filter((r) => r.id !== finishedRun.id),
        ]);
      } else {
        await fetchRuns();
      }
      await onRunFinished();
    } catch (err) {
      arva?.triggerReaction("alert", { durationMs: 4000 });
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menjalankan Agen Pembukuan",
      );
    } finally {
      arva?.setActivityState(null);
      setRunning(false);
    }
  };

  const submitCommand = () => {
    const trimmed = command.trim();
    if (!trimmed || running) return;
    void executeAgent("COMMAND_BAR", trimmed);
    setCommand("");
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCommand();
  };

  const activeRun =
    !running && selectedRunId
      ? runs.find((r) => r.id === selectedRunId) ?? null
      : null;

  const displayPlan = running ? livePlan : (activeRun?.planSteps ?? []);
  const displaySteps: LiveStep[] = running
    ? liveSteps
    : (activeRun?.toolCalls ?? []).map((tc) => ({
        stepIndex: tc.stepIndex,
        toolName: tc.toolName,
        toolCategory: tc.toolCategory,
        status: tc.status,
        outcomeSummary: tc.outcomeSummary,
        durationMs: tc.durationMs,
      }));
  const displayApprovalIds = running
    ? liveApprovalIds
    : (activeRun?.pendingApprovalIds ?? []);
  const displaySummary = running ? liveSummary : (activeRun?.summary ?? "");
  const displayStatus: AgentRun["status"] | null = running
    ? "RUNNING"
    : (activeRun?.status ?? null);
  const displayAdapter = running
    ? liveMode
    : (activeRun?.adapterMode ?? null);
  const displayModelId = running ? liveModelId : (activeRun?.modelId ?? null);
  const displayFallbackUsed = running
    ? liveFallbackUsed
    : Boolean(activeRun?.fallbackUsed);
  const displayFallbackReason = running
    ? liveFallbackReason
    : (activeRun?.fallbackReason ?? null);
  const displayHitlOutcome = !running
    ? (activeRun?.hitlOutcomeSummary ?? null)
    : null;
  const displayAdapterMeta = displayAdapter
    ? formatAdapterModeLabel({
        adapterMode: displayAdapter,
        modelId: displayModelId,
        fallbackUsed: displayFallbackUsed,
      })
    : null;
  const displayInstruction = running
    ? liveInstruction
    : (activeRun?.instruction ?? "");

  return (
    <section
      data-testid="agent-panel"
      aria-labelledby="agen-pembukuan-title"
      className="flex flex-col overflow-hidden rounded-2xl border border-[#DADCE0] bg-[#FFFFFF]"
    >
      {/* Google Blue Top Accent Bar */}
      <div className="h-1 w-full bg-[#1A73E8]" aria-hidden="true" />

      <div className="flex flex-col gap-5 p-5 lg:p-6">
        {/* Agent Header */}
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#D3E3FD]/70 text-[#0B57D0]">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="agen-pembukuan-title"
                className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
              >
                Agen Pembukuan
              </h2>
              <StatusBadge variant="info">
                13 Tool Otonom • 4 Gerbang HITL
              </StatusBadge>
            </div>
            <p className="text-[13px] leading-[18px] text-[#444746]">
              Orkestrator pembukuan untuk{" "}
              <strong className="font-semibold text-[#1F1F1F]">
                {entityName}
              </strong>
              . Agen Pembukuan merapikan dokumen menjadi draf dan selalu meminta
              persetujuan Anda di Gerbang Persetujuan sebelum memposting.
            </p>
          </div>
        </div>

        {/* Compact Synced Percakapan Agen Link */}
        <div
          data-testid="agent-panel-chat-sync"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2.5"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
              Percakapan Agen Tersinkronisasi
            </p>
            <p className="truncate text-[12px] font-medium text-[#1F1F1F]">
              {latestThread
                ? `${latestThread.title} (${latestThread.messageCount} pesan)`
                : "Belum ada utas Percakapan Agen untuk Entitas ini."}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-chat-from-agent-panel"
            onClick={() => arva?.openChat()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#8AB4F8] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-semibold text-[#0B57D0] transition-colors hover:bg-[#E8F0FE]"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Chat</span>
          </button>
        </div>

        {/* One-Click Workflow Button */}
        <div>
          <button
            type="button"
            data-testid="run-agent-workflow-button"
            disabled={running}
            onClick={() => void executeAgent("WORKFLOW", "")}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 py-2.5 text-[14px] font-medium leading-5 text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {running ? "Agen Pembukuan Sedang Bekerja..." : "Jalankan Alur Agen"}
            </span>
          </button>
        </div>

        {/* Plain-Indonesian Command Bar */}
        <form onSubmit={handleCommandSubmit} className="flex flex-col gap-2.5">
          <label
            htmlFor="agent-command-input"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium leading-4 text-[#444746]"
          >
            <MessageSquare
              className="h-3.5 w-3.5 text-[#0B57D0]"
              aria-hidden="true"
            />
            <span>Instruksi untuk Agen Pembukuan (Bahasa Indonesia)</span>
          </label>

          <div className="flex items-end gap-2 rounded-xl border border-[#747775] bg-[#FFFFFF] p-3 transition-colors duration-150 ease-out focus-within:border-[#1A73E8] focus-within:ring-2 focus-within:ring-[#1A73E8]/25">
            <textarea
              id="agent-command-input"
              data-testid="agent-command-input"
              rows={2}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitCommand();
                }
              }}
              disabled={running}
              placeholder="Tulis instruksi sederhana, misalnya: Proses nota dan buat Draf Jurnal..."
              className="w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-5 text-[#1F1F1F] placeholder:text-[#5F6368] focus:outline-none focus:ring-0 disabled:opacity-60"
            />
            <button
              type="submit"
              data-testid="agent-command-submit"
              disabled={running || !command.trim()}
              aria-label="Kirim instruksi ke Agen Pembukuan"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] disabled:bg-[#F1F3F4] disabled:text-[#5F6368] lg:h-10 lg:w-10"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {COMMAND_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={running}
                onClick={() => setCommand(chip)}
                className="inline-flex min-h-[40px] items-center rounded-full border border-[#DADCE0] bg-[#F1F3F4] px-3.5 py-1.5 text-left text-[12px] font-medium leading-4 text-[#1F1F1F] transition-colors duration-150 ease-out hover:border-[#BDC1C6] hover:bg-[#D3E3FD]/50 hover:text-[#041E49] disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] px-3.5 py-2.5 text-[13px] leading-[18px] text-[#B3261E]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Calm Light-Mode Checklist Execution Trace */}
        {(running || activeRun) && (
          <div
            data-testid="agent-trace-panel"
            className="flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DADCE0] pb-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-semibold leading-5 text-[#1F1F1F]">
                    Status Proses Agen Pembukuan
                  </h3>
                  {displayStatus && (
                    <StatusBadge
                      testId="agent-run-status"
                      variant={RUN_STATUS_META[displayStatus].variant}
                      dot
                    >
                      {RUN_STATUS_META[displayStatus].label}
                    </StatusBadge>
                  )}
                  {displayAdapterMeta && (
                    <StatusBadge
                      testId={displayAdapterMeta.testId}
                      variant={displayAdapterMeta.variant}
                    >
                      {displayAdapterMeta.label}
                    </StatusBadge>
                  )}
                </div>
                {displayFallbackUsed && displayFallbackReason && (
                  <p
                    data-testid="agent-fallback-notice"
                    className="rounded-lg border border-[#F9AB00]/50 bg-[#FEF7E0] px-2.5 py-1.5 text-[12px] leading-4 text-[#8A4F00]"
                  >
                    Mode inferensi live beralih ke alur deterministik yang aman:{" "}
                    {displayFallbackReason}
                  </p>
                )}
                {displayInstruction && (
                  <p className="text-[12px] leading-4 text-[#444746]">
                    {displayInstruction}
                  </p>
                )}
              </div>

              {runs.length > 1 && !running && (
                <div className="w-full sm:w-auto">
                  <label htmlFor="agent-run-history" className="sr-only">
                    Pilih riwayat eksekusi Agen Pembukuan
                  </label>
                  <select
                    id="agent-run-history"
                    aria-label="Pilih riwayat eksekusi Agen Pembukuan"
                    value={selectedRunId ?? ""}
                    onChange={(e) => setSelectedRunId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none sm:w-auto"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {formatDateTimeId(r.startedAt)} •{" "}
                        {r.triggerMode === "WORKFLOW"
                          ? "Alur Lengkap"
                          : "Instruksi"}{" "}
                        ({r.toolCalls.length} langkah)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <AgentPipelineVisualizer
              status={displayStatus}
              completedStepCount={displaySteps.length}
              pendingApprovalCount={displayApprovalIds.length}
              hasHitlStep={displaySteps.some((s) => s.toolCategory === "HITL_GATED")}
              isRunning={running}
            />

            {displayPlan.length > 0 && (
              <div className="rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F6368]">
                  Rencana Kerja Agen Pembukuan
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-[13px] leading-[18px] text-[#444746]">
                  {displayPlan.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            {displaySteps.length > 0 && (
              <ol className="flex flex-col gap-2.5">
                {displaySteps.map((step) => {
                  const isHitl = step.toolCategory === "HITL_GATED";
                  return (
                    <motion.li
                      key={`${step.stepIndex}-${step.toolName}`}
                      data-testid="agent-trace-step"
                      initial={
                        prefersReducedMotion ? false : { opacity: 0.01, x: -8 }
                      }
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ ...SPRING_GENTLE, delay: Math.min(step.stepIndex * 0.03, 0.18) }}
                      className={`rounded-xl border bg-[#FFFFFF] px-3.5 py-3 ${
                        isHitl
                          ? "border-[#F9AB00]/70"
                          : "border-[#DADCE0]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-metric text-[12px] font-medium text-[#5F6368] tabular-nums">
                            #{step.stepIndex}
                          </span>
                          {step.status === "RUNNING" ? (
                            <Loader2
                              className="h-4 w-4 shrink-0 animate-spin text-[#1A73E8]"
                              aria-hidden="true"
                            />
                          ) : step.status === "SUCCESS" ? (
                            <CheckCircle2
                              className={`h-4 w-4 shrink-0 ${
                                isHitl ? "text-[#8A4F00]" : "text-[#137333]"
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <AlertTriangle
                              className="h-4 w-4 shrink-0 text-[#C5221F]"
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4 ${
                              isHitl
                                ? "bg-[#FEF7E0] text-[#8A4F00]"
                                : "bg-[#E6F4EA] text-[#137333]"
                            }`}
                          >
                            {isHitl ? "GERBANG HITL" : "OTONOM"}
                          </span>
                          <code className="font-metric rounded-md bg-[#F1F3F4] px-2 py-0.5 text-[11px] font-medium text-[#444746]">
                            {step.toolName}
                          </code>
                        </div>

                        {step.status !== "RUNNING" && (
                          <span className="font-metric inline-flex items-center gap-1 text-[12px] text-[#5F6368] tabular-nums">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {step.durationMs} ms
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 pl-6 text-[13px] leading-[18px] text-[#1F1F1F]">
                        {step.outcomeSummary}
                      </p>
                    </motion.li>
                  );
                })}
              </ol>
            )}

            {/* Prominent Amber HITL Pause Card */}
            {displayApprovalIds.length > 0 && (
              <motion.div
                data-testid="agent-approval-pause"
                initial={
                  prefersReducedMotion ? false : { opacity: 0.01, y: 10, scale: 0.98 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={SPRING_GENTLE}
                className={`flex flex-col gap-3 rounded-xl border border-[#F9AB00]/60 border-l-4 border-l-[#F9AB00] bg-[#FEF7E0] p-4 ${
                  prefersReducedMotion ? "" : "artha-amber-pulse"
                }`}
              >
                <div className="flex items-start gap-2.5 text-[#8A4F00]">
                  <ShieldCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#8A4F00]"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <h4 className="text-[14px] font-semibold leading-5 text-[#8A4F00]">
                      Perlu Persetujuan Anda
                    </h4>
                    <p className="text-[13px] leading-[18px] text-[#8A4F00]">
                      {displayApprovalIds.length} pengajuan berstatus{" "}
                      <strong className="font-semibold">PENDING</strong> berhenti
                      di Gerbang Persetujuan. Buku Besar, Periode Akuntansi, dan
                      status final pajak belum berubah sebelum Anda menyetujuinya.
                    </p>
                  </div>
                </div>

                <div>
                  <Link
                    href="/gerbang-persetujuan"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#F9AB00] bg-[#FFFFFF] px-5 py-2 text-[14px] font-medium leading-5 text-[#8A4F00] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] sm:min-h-[40px] sm:w-auto"
                  >
                    <span>Buka Gerbang Persetujuan</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </motion.div>
            )}

            {displayHitlOutcome && (
              <div
                data-testid="agent-hitl-outcome"
                className="flex items-start gap-2 rounded-xl border border-[#137333]/30 bg-[#E6F4EA] px-3.5 py-2.5 text-[13px] leading-[18px] text-[#137333]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{displayHitlOutcome}</span>
              </div>
            )}

            {displaySummary && !running && (
              <p className="text-[13px] font-medium leading-[18px] text-[#444746]">
                {displaySummary}
              </p>
            )}
          </div>
        )}

        {/* Compact Last Run Metadata Row */}
        {activeRun && !running && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DADCE0] pt-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-[12px] font-medium leading-4 text-[#5F6368]">
                Riwayat Proses Terakhir
              </span>
              <span className="font-metric text-[12px] leading-4 text-[#1F1F1F] tabular-nums">
                {formatDateTimeId(activeRun.startedAt)}
              </span>
            </div>
            <StatusBadge variant={RUN_STATUS_META[activeRun.status].variant}>
              {RUN_STATUS_META[activeRun.status].label}
            </StatusBadge>
          </div>
        )}
      </div>
    </section>
  );
}
