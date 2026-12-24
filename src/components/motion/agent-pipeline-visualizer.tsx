"use client";

import { motion } from "motion/react";
import { Activity, CheckCircle2, FileText, ShieldCheck, Waypoints } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import type { AgentRun } from "@/types/domain";
import { SPRING_SNAPPY } from "./primitives";

type StageState = "idle" | "active" | "done" | "paused" | "error";

interface PipelineStage {
  id: string;
  label: string;
  caption: string;
  state: StageState;
  icon: typeof FileText;
}

export function AgentPipelineVisualizer({
  status,
  completedStepCount,
  pendingApprovalCount,
  hasHitlStep,
  isRunning,
}: {
  status: AgentRun["status"] | null;
  completedStepCount: number;
  pendingApprovalCount: number;
  hasHitlStep: boolean;
  isRunning: boolean;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const isPausedAtHitl =
    pendingApprovalCount > 0 || status === "AWAITING_APPROVAL";
  const isCompleted = status === "COMPLETED" && !isRunning;
  const isFailed = status === "FAILED" && !isRunning;

  const docState: StageState =
    isRunning || completedStepCount > 0 || isPausedAtHitl || isCompleted
      ? "done"
      : "idle";

  const agentState: StageState = isFailed
    ? "error"
    : isRunning
      ? "active"
      : completedStepCount > 0 || isPausedAtHitl || isCompleted
        ? "done"
        : "idle";

  const gateState: StageState = isPausedAtHitl
    ? "paused"
    : isCompleted
      ? "done"
      : hasHitlStep && isRunning
        ? "active"
        : "idle";

  const finalState: StageState = isFailed
    ? "error"
    : isCompleted
      ? "done"
      : isPausedAtHitl
        ? "idle"
        : "idle";

  const stages: PipelineStage[] = [
    {
      id: "doc",
      label: "Dokumen",
      caption: docState === "done" ? "Terbaca" : "Siap",
      state: docState,
      icon: FileText,
    },
    {
      id: "agent",
      label: "Agen AI",
      caption: isRunning
        ? `${completedStepCount} tool...`
        : `${completedStepCount} tool`,
      state: agentState,
      icon: Waypoints,
    },
    {
      id: "hitl",
      label: "Gerbang Persetujuan",
      caption: isPausedAtHitl
        ? `${pendingApprovalCount} tertunda`
        : gateState === "done"
          ? "Aman"
          : "HITL",
      state: gateState,
      icon: ShieldCheck,
    },
    {
      id: "done",
      label: "Selesai",
      caption: isCompleted
        ? "Selesai"
        : isPausedAtHitl
          ? "Menunggu"
          : isFailed
            ? "Gagal"
            : "Terkunci",
      state: finalState,
      icon: CheckCircle2,
    },
  ];

  const getNodeClasses = (state: StageState) => {
    switch (state) {
      case "paused":
        return `border-[#F9AB00] bg-[#FEF7E0] text-[#8A4F00] ${
          prefersReducedMotion ? "" : "artha-amber-pulse"
        }`;
      case "active":
        return "border-[#1A73E8] bg-[#E8F0FE] text-[#0B57D0]";
      case "done":
        return "border-[#34A853] bg-[#E6F4EA] text-[#137333]";
      case "error":
        return "border-[#EA4335] bg-[#FCE8E6] text-[#B3261E]";
      default:
        return "border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]";
    }
  };

  return (
    <section
      data-testid="agent-pipeline-visualizer"
      aria-label="Visualisasi alur kerja Agen Pembukuan"
      className="rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-3.5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.5px] text-[#5F6368]">
          <Activity className="h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
          <span>Alur Eksekusi Langsung</span>
        </span>
        {isPausedAtHitl ? (
          <span
            data-testid="agent-pipeline-hitl-pulse"
            className={`inline-flex items-center gap-1.5 rounded-full border border-[#F9AB00]/70 bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A4F00] ${
              prefersReducedMotion ? "" : "artha-amber-pulse"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Berhenti di Gerbang Persetujuan ({pendingApprovalCount})</span>
          </span>
        ) : isCompleted ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#137333]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Selesai</span>
          </span>
        ) : null}
      </div>

      <ol className="grid grid-cols-4 items-start gap-1">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          const prevDone = idx > 0 && stages[idx - 1].state === "done";
          const nextFlowing =
            !prefersReducedMotion &&
            idx > 0 &&
            (stages[idx].state === "active" ||
              (stages[idx - 1].state === "active" && stages[idx].state === "idle"));

          return (
            <li
              key={stage.id}
              data-stage-state={stage.state}
              className="relative flex min-w-0 flex-col items-center gap-1.5 text-center"
            >
              {/* Animated connector line from previous node */}
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[18px] right-1/2 left-[-50%] h-[2px] overflow-hidden bg-[#DADCE0]"
                >
                  {stage.state === "paused" ? (
                    <span className="block h-full w-full bg-[#F9AB00]" />
                  ) : prevDone ? (
                    <span className="block h-full w-full bg-[#34A853]" />
                  ) : null}
                  {nextFlowing && (
                    <span className="artha-connector-flow absolute inset-y-0 left-0 w-1/2 bg-[#1A73E8]" />
                  )}
                </span>
              )}

              <motion.span
                initial={false}
                animate={{
                  scale:
                    !prefersReducedMotion &&
                    (stage.state === "active" || stage.state === "paused")
                      ? 1.06
                      : 1,
                }}
                transition={SPRING_SNAPPY}
                className={`relative z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors ${getNodeClasses(
                  stage.state,
                )}`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              </motion.span>

              <div className="min-w-0 px-0.5">
                <p className="truncate text-[11px] font-semibold leading-4 text-[#1F1F1F]">
                  {stage.id === "hitl" ? "Gerbang HITL" : stage.label}
                </p>
                <p
                  className={`font-metric truncate text-[10px] leading-3.5 tabular-nums ${
                    stage.state === "paused"
                      ? "font-semibold text-[#8A4F00]"
                      : stage.state === "done"
                        ? "text-[#137333]"
                        : stage.state === "active"
                          ? "font-medium text-[#0B57D0]"
                          : stage.state === "error"
                            ? "text-[#B3261E]"
                            : "text-[#5F6368]"
                  }`}
                >
                  {stage.caption}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
