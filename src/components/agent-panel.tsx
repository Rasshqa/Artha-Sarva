"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  Send,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { formatDateTimeId } from "@/lib/format";
import type {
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
  "Proses semua nota, rekonsiliasi BCA, deteksi Anomali, buat Draf Jurnal & ajukan ke Gerbang Persetujuan.",
  "Hitung Ringkasan Pajak awal dan cari sitasi regulasi PP 55/2022.",
  "Ajukan Tutup Buku Desember 2026 ke Gerbang Persetujuan.",
];

const RUN_STATUS_META: Record<
  AgentRun["status"],
  { label: string; className: string }
> = {
  RUNNING: {
    label: "Sedang Berjalan",
    className: "border-sky-200 bg-sky-50 text-sky-800",
  },
  AWAITING_APPROVAL: {
    label: "Menunggu Gerbang Persetujuan",
    className: "border-amber-300 bg-amber-50 text-amber-900",
  },
  COMPLETED: {
    label: "Selesai",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  FAILED: {
    label: "Gagal",
    className: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

export function AgentPanel({
  entityId,
  entityName,
  onRunFinished,
}: {
  entityId: string;
  entityName: string;
  onRunFinished: () => Promise<void> | void;
}) {
  const [command, setCommand] = useState("");
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  // Live streaming state for active execution
  const [liveMode, setLiveMode] = useState<"LIVE" | "STUB" | null>(null);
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

  useEffect(() => {
    setRuns([]);
    setSelectedRunId(null);
    setLiveSteps([]);
    setLivePlan([]);
    setLiveApprovalIds([]);
    setLiveSummary("");
    setLiveInstruction("");
    setErrorMsg(null);
    void fetchRuns();
  }, [entityId, fetchRuns]);

  const executeAgent = async (
    triggerMode: AgentRunTriggerMode,
    instruction: string,
  ) => {
    setRunning(true);
    setErrorMsg(null);
    setLivePlan([]);
    setLiveSteps([]);
    setLiveApprovalIds([]);
    setLiveSummary("");
    setLiveInstruction(instruction);
    setLiveMode(null);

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
      let completedRun: AgentRun | null = null;

      const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;
        const event = JSON.parse(line) as AgentStreamEvent;

        if (event.type === "run_started") {
          setLiveMode(event.adapterMode);
          setLiveInstruction(event.instruction);
        } else if (event.type === "plan") {
          setLivePlan(event.steps);
        } else if (event.type === "tool_call_start") {
          setLiveSteps((prev) => [
            ...prev,
            {
              stepIndex: event.stepIndex,
              toolName: event.toolName,
              toolCategory: event.toolCategory,
              status: "RUNNING",
              outcomeSummary: "Menjalankan tool...",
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
          completedRun = event.run;
          setLiveSummary(event.run.summary);
          setLiveApprovalIds(event.run.pendingApprovalIds);
          setSelectedRunId(event.run.id);
        } else if (event.type === "run_error") {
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

      if (completedRun) {
        setRuns((prev) => [
          completedRun!,
          ...prev.filter((r) => r.id !== completedRun!.id),
        ]);
      } else {
        await fetchRuns();
      }
      await onRunFinished();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menjalankan Agen Pembukuan",
      );
    } finally {
      setRunning(false);
    }
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || running) return;
    void executeAgent("COMMAND_BAR", trimmed);
    setCommand("");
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
  const displayInstruction = running
    ? liveInstruction
    : (activeRun?.instruction ?? "");

  return (
    <section
      data-testid="agent-panel"
      className="rounded-xl border border-emerald-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Bot className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              Agen Pembukuan Otonom (HITL)
            </h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              10 Tool Otonom • 4 Gerbang HITL
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Satu orkestrator terpadu untuk{" "}
            <strong className="text-slate-800">{entityName}</strong>. Setiap
            tindakan berisiko (posting Buku Besar, Jurnal Koreksi, Tutup Buku,
            finalisasi pajak) wajib berhenti di{" "}
            <strong>Gerbang Persetujuan</strong>.
          </p>
        </div>

        <button
          type="button"
          data-testid="run-agent-workflow-button"
          disabled={running}
          onClick={() => void executeAgent("WORKFLOW", "")}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          Jalankan Agen Pembukuan
        </button>
      </div>

      {/* Bahasa Indonesia Agent Command Bar */}
      <form onSubmit={handleCommandSubmit} className="mt-4 space-y-2.5">
        <label
          htmlFor="agent-command-input"
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
        >
          <Terminal className="h-3.5 w-3.5 text-emerald-700" />
          Command Bar Agen (Bahasa Indonesia)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="agent-command-input"
            data-testid="agent-command-input"
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            disabled={running}
            placeholder="Contoh: Proses semua nota, rekonsiliasi BCA, deteksi Anomali, dan ajukan Draf Jurnal..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            data-testid="agent-command-submit"
            disabled={running || !command.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Kirim Instruksi
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COMMAND_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={running}
              onClick={() => setCommand(chip)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Execution Trace Panel */}
      {(running || activeRun) && (
        <div
          data-testid="agent-trace-panel"
          className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Jejak Eksekusi Agen Pembukuan
                </h3>
                {displayStatus && (
                  <span
                    data-testid="agent-run-status"
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${RUN_STATUS_META[displayStatus].className}`}
                  >
                    {RUN_STATUS_META[displayStatus].label}
                  </span>
                )}
                {displayAdapter && (
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                    {displayAdapter === "LIVE"
                      ? "Gemini 2.5 Flash Live"
                      : "Stub Deterministik"}
                  </span>
                )}
              </div>
              {displayInstruction && (
                <p className="text-xs text-slate-600">{displayInstruction}</p>
              )}
            </div>

            {runs.length > 1 && !running && (
              <select
                aria-label="Pilih riwayat eksekusi Agen Pembukuan"
                value={selectedRunId ?? ""}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {formatDateTimeId(r.startedAt)} •{" "}
                    {r.triggerMode === "WORKFLOW" ? "Workflow" : "Command Bar"}{" "}
                    ({r.toolCalls.length} tool)
                  </option>
                ))}
              </select>
            )}
          </div>

          {displayPlan.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Dekomposisi Tugas
              </p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                {displayPlan.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {displaySteps.length > 0 && (
            <ol className="space-y-2">
              {displaySteps.map((step) => {
                const isHitl = step.toolCategory === "HITL_GATED";
                return (
                  <li
                    key={`${step.stepIndex}-${step.toolName}`}
                    data-testid="agent-trace-step"
                    className={`rounded-lg border bg-white px-3.5 py-2.5 text-xs ${
                      isHitl ? "border-amber-300" : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">
                          #{step.stepIndex}
                        </span>
                        {step.status === "RUNNING" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
                        ) : step.status === "SUCCESS" ? (
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              isHitl ? "text-amber-600" : "text-emerald-600"
                            }`}
                          />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                        )}
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-900">
                          {step.toolName}
                        </code>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isHitl
                              ? "bg-amber-100 text-amber-900"
                              : "bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {isHitl ? "GERBANG HITL" : "OTONOM"}
                        </span>
                      </div>
                      {step.status !== "RUNNING" && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                          <Clock className="h-3 w-3" />
                          {step.durationMs} ms
                        </span>
                      )}
                    </div>
                    <p className="mt-1 pl-6 text-slate-700">
                      {step.outcomeSummary}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}

          {displayApprovalIds.length > 0 && (
            <div
              data-testid="agent-approval-pause"
              className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">
                    Eksekusi berhenti di Gerbang Persetujuan
                  </p>
                  <p className="mt-0.5 text-amber-900">
                    {displayApprovalIds.length} pengajuan berstatus{" "}
                    <strong>PENDING</strong> menunggu keputusan akuntan. Buku
                    Besar, Periode Akuntansi, dan status final pajak belum
                    berubah.
                  </p>
                </div>
              </div>
              <Link
                href="/gerbang-persetujuan"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Tinjau Gerbang Persetujuan
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {displaySummary && !running && (
            <p className="text-xs font-medium text-slate-700">
              {displaySummary}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
