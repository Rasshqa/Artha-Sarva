"use client";

import { type RefObject, useEffect, useState } from "react";
import { useMotionValue, useSpring } from "motion/react";

const PUPIL_MAX_X = 4.2;
const PUPIL_MAX_Y = 3.0;
const HEAD_TILT_MAX = 5.5;
const HEAD_SHIFT_MAX = 2.4;

/**
 * Reactive, SSR-safe prefers-reduced-motion hook.
 * Avoids framer-motion v15's non-reactive useReducedMotion snapshot limitation.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Tracks pointer position relative to an element's center using damped springs.
 * Immediately resets and stops listening when `enabled` is false (e.g. reduced motion or sleeping).
 */
export function usePointerTracking(
  ref: RefObject<SVGSVGElement | null>,
  enabled: boolean,
) {
  const rawPupilX = useMotionValue(0);
  const rawPupilY = useMotionValue(0);
  const rawHeadRotate = useMotionValue(0);
  const rawHeadX = useMotionValue(0);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.65 };
  const pupilX = useSpring(rawPupilX, springConfig);
  const pupilY = useSpring(rawPupilY, springConfig);
  const headRotate = useSpring(rawHeadRotate, springConfig);
  const headX = useSpring(rawHeadX, springConfig);

  useEffect(() => {
    if (!enabled) {
      rawPupilX.set(0);
      rawPupilY.set(0);
      rawHeadRotate.set(0);
      rawHeadX.set(0);
      return;
    }

    function handlePointerMove(event: PointerEvent) {
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = event.clientX - centerX;
      const dy = event.clientY - centerY;
      const distance = Math.max(Math.min(window.innerWidth, window.innerHeight) * 0.45, 220);

      const nx = Math.max(-1, Math.min(1, dx / distance));
      const ny = Math.max(-1, Math.min(1, dy / distance));

      rawPupilX.set(Number((nx * PUPIL_MAX_X).toFixed(2)));
      rawPupilY.set(Number((ny * PUPIL_MAX_Y).toFixed(2)));
      rawHeadRotate.set(Number((nx * HEAD_TILT_MAX).toFixed(2)));
      rawHeadX.set(Number((nx * HEAD_SHIFT_MAX).toFixed(2)));
    }

    function handlePointerLeave() {
      rawPupilX.set(0);
      rawPupilY.set(0);
      rawHeadRotate.set(0);
      rawHeadX.set(0);
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
    };
  }, [enabled, rawHeadRotate, rawHeadX, rawPupilX, rawPupilY, ref]);

  return { pupilX, pupilY, headRotate, headX };
}

/**
 * Triggers natural periodic blinks while `enabled` is true.
 */
export function useAutonomousBlink(enabled: boolean): boolean {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setBlinking(false);
      return;
    }

    let outerTimer: number | undefined;
    let innerTimer: number | undefined;
    let cancelled = false;

    const scheduleBlink = () => {
      const delayMs = 3100 + Math.floor(Math.random() * 2400);
      outerTimer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinking(true);
        innerTimer = window.setTimeout(() => {
          if (cancelled) return;
          setBlinking(false);
          scheduleBlink();
        }, 145);
      }, delayMs);
    };

    scheduleBlink();

    return () => {
      cancelled = true;
      if (outerTimer !== undefined) window.clearTimeout(outerTimer);
      if (innerTimer !== undefined) window.clearTimeout(innerTimer);
    };
  }, [enabled]);

  return blinking;
}

/**
 * Fires `onSleep` after `timeoutMs` of user inactivity and `onWake` on next activity.
 */
export function useIdleSleep(options: {
  timeoutMs: number;
  enabled: boolean;
  onSleep: () => void;
  onWake: () => void;
}) {
  const { timeoutMs, enabled, onSleep, onWake } = options;

  useEffect(() => {
    if (!enabled) return;

    let timer: number | undefined;
    let isSleeping = false;

    const resetTimer = () => {
      if (isSleeping) {
        isSleeping = false;
        onWake();
      }
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        isSleeping = true;
        onSleep();
      }, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = [
      "pointermove",
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
    ];

    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    resetTimer();

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [enabled, onSleep, onWake, timeoutMs]);
}
