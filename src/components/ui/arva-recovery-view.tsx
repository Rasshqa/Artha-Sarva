"use client";

import Link from "next/link";
import { ArvaAvatar, type ArvaState } from "@/components/arva";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";

interface ArvaRecoveryViewProps {
  testId: string;
  arvaState: ArvaState;
  statusLabel: string;
  statusTone?: "error" | "info";
  title: string;
  description: string;
  digest?: string;
  onRetry?: () => void;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  usePlainAnchors?: boolean;
}

export function ArvaRecoveryView({
  testId,
  arvaState,
  statusLabel,
  statusTone = "error",
  title,
  description,
  digest,
  onRetry,
  primaryHref = "/dashboard",
  primaryLabel = "Kembali ke Dashboard",
  secondaryHref,
  secondaryLabel,
  usePlainAnchors = false,
}: ArvaRecoveryViewProps) {
  const statusColor =
    statusTone === "error" ? "text-[#B3261E]" : "text-[#0B57D0]";
  const haloColor =
    statusTone === "error" ? "bg-[#FCE8E6]/70" : "bg-[#E8F0FE]/80";

  const renderNav = (
    href: string,
    label: string,
    variant: "primary" | "secondary",
  ) => {
    const className =
      variant === "primary"
        ? "inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1A73E8] px-6 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
        : "inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#747775] bg-[#FFFFFF] px-6 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]";

    if (usePlainAnchors) {
      return (
        <a href={href} className={className}>
          {label}
        </a>
      );
    }
    return (
      <Link href={href} className={className}>
        {label}
      </Link>
    );
  };

  return (
    <div
      data-testid={testId}
      className="flex min-h-[70vh] w-full items-center justify-center bg-[#F8F9FA] px-4 py-12"
    >
      <section className="flex w-full max-w-lg flex-col items-center gap-6 rounded-[24px] border border-[#DADCE0] bg-[#FFFFFF] p-6 text-center sm:p-10">
        <ArthaSarvaLogo compact />

        <div
          className={`flex h-40 w-40 items-center justify-center rounded-full ${haloColor}`}
        >
          <ArvaAvatar state={arvaState} size={136} interactive={false} />
        </div>

        <div className="flex flex-col gap-2">
          <p
            className={`text-[12px] font-semibold uppercase tracking-[0.4px] ${statusColor}`}
          >
            {statusLabel}
          </p>
          <h1 className="font-headline text-[22px] font-semibold leading-8 tracking-[-0.2px] text-[#1F1F1F] sm:text-[24px] text-balance">
            {title}
          </h1>
          <p className="text-[14px] leading-6 text-[#444746] text-pretty">
            {description}
          </p>
          {digest && (
            <p className="font-metric mt-1 text-[12px] text-[#5F6368] tabular-nums">
              Kode referensi: {digest}
            </p>
          )}
        </div>

        <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
          {onRetry ? (
            <>
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#1A73E8] px-6 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
              >
                Coba Lagi
              </button>
              {renderNav(primaryHref, primaryLabel, "secondary")}
            </>
          ) : (
            <>
              {renderNav(primaryHref, primaryLabel, "primary")}
              {secondaryHref && secondaryLabel
                ? renderNav(secondaryHref, secondaryLabel, "secondary")
                : null}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
