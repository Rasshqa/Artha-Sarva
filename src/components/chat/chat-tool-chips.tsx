"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { AgentChatToolSummary } from "@/types/domain";

export interface LiveChatToolItem extends AgentChatToolSummary {
  isRunning?: boolean;
}

export function ChatToolChips({ tools }: { tools: LiveChatToolItem[] }) {
  const [expanded, setExpanded] = useState(false);

  if (tools.length === 0) return null;

  const hitlCount = tools.filter((t) => t.toolCategory === "HITL_GATED").length;
  const autonomousCount = tools.length - hitlCount;

  return (
    <div
      data-testid="chat-tool-chips"
      className="mt-2 rounded-xl border border-[#DADCE0] bg-[#F8F9FA]"
    >
      <button
        type="button"
        data-testid="chat-tool-chips-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12px] font-medium text-[#444746] transition-colors hover:bg-[#F1F3F4]"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5 shrink-0 text-[#0B57D0]" aria-hidden="true" />
          <span className="text-[#1F1F1F]">{tools.length} tool dieksekusi</span>
          {autonomousCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">
              {autonomousCount} OTONOM
            </span>
          )}
          {hitlCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2 py-0.5 text-[10px] font-semibold text-[#8A4F00]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {hitlCount} GERBANG HITL
            </span>
          )}
        </span>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-[#5F6368]" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-[#5F6368]" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <ul className="flex flex-col gap-1.5 border-t border-[#DADCE0] p-2.5">
          {tools.map((tool, idx) => {
            const isHitl = tool.toolCategory === "HITL_GATED";
            return (
              <li
                key={`${tool.stepIndex}-${tool.toolName}-${idx}`}
                data-testid="chat-tool-chip-item"
                className={`rounded-lg border bg-[#FFFFFF] px-2.5 py-2 ${
                  isHitl ? "border-[#F9AB00]/60" : "border-[#DADCE0]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {tool.isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#1A73E8]" aria-hidden="true" />
                    ) : tool.status === "SUCCESS" ? (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isHitl ? "text-[#8A4F00]" : "text-[#137333]"
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#C5221F]" aria-hidden="true" />
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-3 ${
                        isHitl
                          ? "bg-[#FEF7E0] text-[#8A4F00]"
                          : "bg-[#E6F4EA] text-[#137333]"
                      }`}
                    >
                      {isHitl ? "GERBANG HITL" : "OTONOM"}
                    </span>
                    <code className="font-metric truncate rounded bg-[#F1F3F4] px-1.5 py-0.5 text-[11px] font-medium text-[#1F1F1F]">
                      {tool.toolName}
                    </code>
                  </div>
                  {!tool.isRunning && (
                    <span className="font-metric inline-flex items-center gap-0.5 text-[11px] text-[#5F6368] tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {tool.durationMs} ms
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12px] leading-4 text-[#444746]">
                  {tool.outcomeSummary}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
