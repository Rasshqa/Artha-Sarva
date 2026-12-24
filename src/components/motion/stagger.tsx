"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import { SPRING_GENTLE } from "./primitives";

export function StaggerContainer({
  children,
  className = "",
  delay = 0,
  stagger = 0.05,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const reduced = usePrefersReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren: delay,
            staggerChildren: stagger,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0.01, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: SPRING_GENTLE,
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionFadeIn({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = usePrefersReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0.01, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING_GENTLE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ShimmerSkeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`artha-shimmer rounded-lg ${className}`.trim()}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Memuat konteks Entitas..."
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-32 lg:gap-7 lg:pb-8"
    >
      <div className="flex flex-col gap-2">
        <ShimmerSkeleton className="h-3.5 w-32 rounded-full" />
        <ShimmerSkeleton className="h-7 w-72 max-w-full" />
        <ShimmerSkeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 lg:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <ShimmerSkeleton className="h-3.5 w-24" />
              <ShimmerSkeleton className="h-5 w-5 rounded-full" />
            </div>
            <ShimmerSkeleton className="h-7 w-32 max-w-full" />
            <ShimmerSkeleton className="h-3.5 w-28" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="flex flex-col gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-5"
          >
            <ShimmerSkeleton className="h-10 w-10 rounded-lg" />
            <ShimmerSkeleton className="h-5 w-36" />
            <ShimmerSkeleton className="h-4 w-full" />
          </div>
        ))}
      </div>

      <span className="sr-only">Memuat konteks Entitas...</span>
    </div>
  );
}
