import type { ReactNode } from "react";

export type StatusBadgeVariant =
  | "success"
  | "warning"
  | "error"
  | "info"
  | "neutral";

const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-[#E6F4EA] text-[#137333]",
  warning: "bg-[#FEF7E0] text-[#8A4F00]",
  error: "bg-[#FCE8E6] text-[#B3261E]",
  info: "bg-[#E8F0FE] text-[#0B57D0]",
  neutral: "bg-[#F1F3F4] text-[#444746] border border-[#DADCE0]/80",
};

const DOT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-[#137333]",
  warning: "bg-[#F9AB00]",
  error: "bg-[#EA4335]",
  info: "bg-[#0B57D0]",
  neutral: "bg-[#5F6368]",
};

export function StatusBadge({
  variant = "neutral",
  dot = false,
  icon,
  children,
  className = "",
  testId,
}: {
  variant?: StatusBadgeVariant;
  dot?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium leading-4 tracking-[0.15px] ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {dot && (
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASSES[variant]}`}
          aria-hidden="true"
        />
      )}
      {icon}
      <span>{children}</span>
    </span>
  );
}
