"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { SPRING_STAMP } from "./primitives";

const CONFETTI_PARTICLES = [
  { x: -64, y: -38, rotate: -22, color: "#1A73E8", size: "h-2 w-2 rounded-full" },
  { x: 66, y: -34, rotate: 28, color: "#34A853", size: "h-2.5 w-1.5 rounded-sm" },
  { x: -48, y: 36, rotate: 40, color: "#F9AB00", size: "h-2 w-2 rounded-full" },
  { x: 52, y: 38, rotate: -35, color: "#4285F4", size: "h-2.5 w-1.5 rounded-sm" },
  { x: -78, y: 4, rotate: 18, color: "#34A853", size: "h-1.5 w-2.5 rounded-sm" },
  { x: 78, y: 2, rotate: -14, color: "#F9AB00", size: "h-2 w-2 rounded-full" },
  { x: -24, y: -48, rotate: 52, color: "#4285F4", size: "h-2 w-2 rounded-full" },
  { x: 24, y: -50, rotate: -48, color: "#1A73E8", size: "h-2.5 w-1.5 rounded-sm" },
  { x: -16, y: 46, rotate: -20, color: "#EA4335", size: "h-1.5 w-1.5 rounded-full" },
  { x: 18, y: 44, rotate: 25, color: "#34A853", size: "h-2 w-2 rounded-full" },
];

/**
 * Tactile, non-blocking posting celebration rendered after an accountant approves
 * a proposal at the Gerbang Persetujuan.
 */
export function PostingCelebration({
  visible,
  label = "TERPOSTING",
  subtitle = "Keputusan Anda dicatat permanen ke Jejak Audit.",
}: {
  visible: boolean;
  label?: string;
  subtitle?: string;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="posting-celebration"
          role="status"
          aria-live="polite"
          data-testid="posting-celebration-stamp"
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.94 }}
          transition={prefersReducedMotion ? { duration: 0.01 } : { duration: 0.22 }}
          className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4"
        >
          <div className="relative inline-flex items-center justify-center">
            {/* Micro-confetti burst (disabled under prefers-reduced-motion) */}
            {!prefersReducedMotion && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                {CONFETTI_PARTICLES.map((p, idx) => (
                  <motion.span
                    key={idx}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 0.4, rotate: 0 }}
                    animate={{
                      opacity: [1, 1, 0],
                      x: p.x * 1.45,
                      y: p.y * 1.25,
                      scale: [0.6, 1.1, 0.85],
                      rotate: p.rotate,
                    }}
                    transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                    style={{ backgroundColor: p.color }}
                    className={`absolute ${p.size}`}
                  />
                ))}
              </span>
            )}

            {/* Tactile TERPOSTING stamp card */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1 }
                  : { opacity: 0, scale: 0.72, rotate: -6, y: -12 }
              }
              animate={{ opacity: 1, scale: 1, rotate: prefersReducedMotion ? 0 : -1.5, y: 0 }}
              transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_STAMP}
              className="m3-dialog-shadow relative flex items-center gap-3 rounded-2xl border-2 border-[#137333] bg-[#FFFFFF] px-5 py-3 text-left"
            >
              <motion.span
                initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.3, rotate: -25 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_STAMP}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6F4EA] text-[#137333]"
              >
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </motion.span>
              <div className="flex flex-col">
                <span className="inline-flex w-fit items-center rounded-md border border-[#137333]/50 bg-[#E6F4EA] px-2 py-0.5 text-[11px] font-bold tracking-[0.12em] text-[#137333]">
                  {label}
                </span>
                <span className="mt-0.5 text-[12px] font-medium text-[#444746]">
                  {subtitle}
                </span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
