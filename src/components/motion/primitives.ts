import type { Transition } from "motion/react";

/**
 * Shared Expressive Purposeful Motion (MOTION 3, ADR-0004) presets.
 * Keep financial data calm and readable while giving navigation, sheets,
 * pipeline progress, and HITL approvals crisp spring feedback.
 */
export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export const SPRING_GENTLE: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 26,
  mass: 0.85,
};

export const SPRING_STAMP: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 22,
  mass: 0.7,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.2,
} as const;
