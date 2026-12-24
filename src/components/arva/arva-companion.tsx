"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, X } from "lucide-react";
import { ArvaAvatar } from "./arva-avatar";
import { useArva } from "./arva-provider";
import { ARVA_STATE_META } from "./types";

const BADGE_CLASSES: Record<
  (typeof ARVA_STATE_META)[keyof typeof ARVA_STATE_META]["badgeTone"],
  string
> = {
  info: "border-[#D3E3FD] bg-[#E8F0FE] text-[#0B57D0]",
  success: "border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]",
  warning: "border-[#F9AB00]/50 bg-[#FEF7E0] text-[#8A4F00]",
  error: "border-[#F5C2C0] bg-[#FCE8E6] text-[#B3261E]",
  neutral: "border-[#DADCE0] bg-[#F1F3F4] text-[#444746]",
};

/**
 * Floating non-intrusive Arva companion mounted in the application shell.
 * Positioned at bottom-left on mobile (<1024px) above the 5-tab bottom nav so it never collides
 * with bottom-right extended FABs, and at bottom-right on desktop (>=1024px).
 */
export function ArvaCompanion() {
  const {
    state,
    stateLabel,
    chatOpen,
    coachingOpen,
    coaching,
    handleCompanionClick,
    dismissCoaching,
  } = useArva();

  useEffect(() => {
    if (!coachingOpen || chatOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dismissCoaching();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [coachingOpen, chatOpen, dismissCoaching]);

  const meta = ARVA_STATE_META[state];

  return (
    <div
      data-testid="arva-companion"
      className="pointer-events-none fixed bottom-[96px] left-3 z-20 flex flex-col items-start gap-2 lg:right-5 lg:bottom-5 lg:left-auto lg:items-end"
    >
      <AnimatePresence>
        {!chatOpen && coachingOpen && coaching && (
          <motion.aside
            role="status"
            aria-live="polite"
            data-testid="arva-coaching-bubble"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="m3-dialog-shadow pointer-events-auto w-[min(288px,calc(100vw-24px))] rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-3.5 text-left"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold leading-4 text-[#0B57D0]">
                  {coaching.title}
                </p>
                <p className="mt-1 text-[13px] leading-[18px] text-[#1F1F1F]">
                  {coaching.message}
                </p>
              </div>
              <button
                type="button"
                data-testid="arva-coaching-dismiss"
                onClick={dismissCoaching}
                aria-label="Tutup pesan Arva"
                className="-mt-1 -mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F1F3F4]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {coaching.action && (
              <div className="mt-2.5">
                <Link
                  href={coaching.action.href}
                  onClick={dismissCoaching}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#E8F0FE] px-3 py-1 text-[12px] font-semibold text-[#0B57D0] transition-colors hover:bg-[#D3E3FD]"
                >
                  <span>{coaching.action.label}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      <div className="pointer-events-auto flex flex-col items-center gap-1">
        <motion.button
          type="button"
          data-testid="arva-companion-trigger"
          onClick={handleCompanionClick}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          aria-label={`Arva (${stateLabel}). Klik untuk membuka Percakapan Agen`}
          title={`Arva: ${stateLabel}`}
          className="drive-pill-shadow group relative inline-flex h-14 w-14 items-center justify-center rounded-full border border-[#DADCE0] bg-[#FFFFFF]/95 p-1 backdrop-blur-xs transition-colors hover:border-[#8AB4F8] focus-visible:outline-2 focus-visible:outline-[#0B57D0] lg:h-[78px] lg:w-[78px] lg:p-1"
        >
          <ArvaAvatar
            state={state}
            interactive
            className="h-12 w-12 lg:h-[68px] lg:w-[68px]"
          />
        </motion.button>

        <span
          data-testid="arva-state-label"
          className={`hidden max-w-[148px] truncate rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4 shadow-xs lg:inline-flex ${BADGE_CLASSES[meta.badgeTone]}`}
        >
          {stateLabel}
        </span>
      </div>
    </div>
  );
}
