"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { SPRING_SNAPPY } from "@/components/motion/primitives";

export function ResponsiveSheet({
  open,
  onClose,
  title,
  description,
  maxWidthClass = "max-w-[460px]",
  testId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidthClass?: string;
  testId?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const dialogEl = dialogRef.current;
      if (dialogEl && !dialogEl.contains(document.activeElement)) {
        const autoFocusTarget = dialogEl.querySelector<HTMLElement>(
          "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])",
        );
        if (autoFocusTarget) {
          autoFocusTarget.focus();
        } else {
          dialogEl.focus();
        }
      }
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocused?.isConnected) {
        previousFocused.focus();
      }
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          key="responsive-sheet-root"
          className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:overflow-y-auto lg:p-6"
        >
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label="Tutup dialog"
            onClick={onClose}
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.16 }}
            className="fixed inset-0 bg-[#1F1F1F]/45"
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            data-testid={testId}
            tabIndex={-1}
            initial={
              prefersReducedMotion ? false : { opacity: 0.01, y: 28, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, y: 20, scale: 0.98 }
            }
            transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
            className={`m3-sheet-shadow lg:m3-dialog-shadow relative z-10 my-0 flex max-h-[90vh] w-full flex-col gap-5 overflow-y-auto rounded-t-[24px] bg-[#FFFFFF] px-6 pt-3 pb-7 focus:outline-none lg:my-auto lg:rounded-[24px] lg:p-7 ${maxWidthClass}`}
          >
            {/* Mobile bottom sheet drag handle */}
            <div className="flex justify-center pb-0.5 lg:hidden" aria-hidden="true">
              <span className="h-1 w-8 rounded-full bg-[#BDC1C6]" />
            </div>

            {/* Header */}
            <header className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h2
                  id={titleId}
                  className="text-[20px] font-semibold leading-7 tracking-[-0.1px] text-[#1F1F1F]"
                >
                  {title}
                </h2>
                {description && (
                  <p
                    id={descId}
                    className="text-[13px] leading-[18px] text-[#5F6368]"
                  >
                    {description}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog"
                className="-mr-2 -mt-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#444746] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] lg:h-11 lg:w-11"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
