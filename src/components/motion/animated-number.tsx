"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionValue, useSpring } from "motion/react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { formatIdr } from "@/lib/format";

function useSpringDisplayNumber(target: number): number {
  const prefersReducedMotion = usePrefersReducedMotion();
  const safeTarget = Number.isFinite(target) ? target : 0;
  const motionValue = useMotionValue(safeTarget);
  const spring = useSpring(motionValue, {
    stiffness: 180,
    damping: 26,
    mass: 0.7,
  });

  // Always start synchronously at target so SSR and initial assertions never flash 0.
  const [display, setDisplay] = useState(safeTarget);
  const isFirstRender = useRef(true);

  useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      if (Math.abs(latest - safeTarget) < 0.5) {
        setDisplay(safeTarget);
      } else {
        setDisplay(latest);
      }
    });
    return () => unsubscribe();
  }, [spring, safeTarget]);

  useEffect(() => {
    if (prefersReducedMotion || isFirstRender.current) {
      isFirstRender.current = false;
      motionValue.jump(safeTarget);
      setDisplay(safeTarget);
      return;
    }
    motionValue.set(safeTarget);
  }, [motionValue, prefersReducedMotion, safeTarget]);

  return display;
}

export function AnimatedRupiah({
  value,
  className = "",
  testId,
  prefix = "",
}: {
  value: number;
  className?: string;
  testId?: string;
  prefix?: string;
}) {
  const display = useSpringDisplayNumber(value);
  return (
    <span
      data-testid={testId}
      className={`font-metric tabular-nums ${className}`.trim()}
    >
      {prefix}
      {formatIdr(display)}
    </span>
  );
}

export function AnimatedCounter({
  value,
  className = "",
  testId,
}: {
  value: number;
  className?: string;
  testId?: string;
}) {
  const display = useSpringDisplayNumber(value);
  return (
    <span
      data-testid={testId}
      className={`font-metric tabular-nums ${className}`.trim()}
    >
      {Math.round(display)}
    </span>
  );
}
