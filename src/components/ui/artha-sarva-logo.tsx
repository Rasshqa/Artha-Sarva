"use client";

import { useId } from "react";

export function ArthaSarvaLogo({
  showWordmark = true,
  compact = false,
}: {
  showWordmark?: boolean;
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const leftGradId = `artha-ribbon-left-${uid}`;
  const rightGradId = `artha-ribbon-right-${uid}`;
  const iconSize = compact ? 28 : 34;

  return (
    <span
      data-testid="artha-sarva-logo"
      className="inline-flex shrink-0 items-center gap-2.5"
    >
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        aria-hidden="true"
      >
        {/* Geometric blue "A" ribbon mark aligned with Arva's visual language */}
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-hidden="true"
        >
          <title>Logo Artha Sarva</title>
          <defs>
            <linearGradient
              id={leftGradId}
              x1="6"
              y1="35"
              x2="24"
              y2="5"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#1557B0" />
              <stop offset="55%" stopColor="#1A73E8" />
              <stop offset="100%" stopColor="#4285F4" />
            </linearGradient>
            <linearGradient
              id={rightGradId}
              x1="18"
              y1="8"
              x2="34"
              y2="34"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#7BB3F7" />
              <stop offset="100%" stopColor="#1A73E8" />
            </linearGradient>
          </defs>
          {/* Left blue ribbon leg curving smoothly into rounded apex */}
          <path
            d="M15.7 7.1C17.6 3.8 22.4 3.8 24.3 7.1L25.4 9.0L20.0 18.8L13.1 31.1C11.8 33.4 8.9 34.2 6.6 32.9C4.3 31.6 3.5 28.7 4.8 26.4L15.7 7.1Z"
            fill={`url(#${leftGradId})`}
          />
          {/* Right folded sky-blue ribbon leg */}
          <path
            d="M21.0 11.4C22.3 9.2 25.5 9.2 26.8 11.4L35.2 26.4C36.5 28.7 35.7 31.6 33.4 32.9C31.1 34.2 28.2 33.4 26.9 31.1L18.9 16.9C18.3 15.8 18.3 14.5 18.9 13.4L21.0 11.4Z"
            fill={`url(#${rightGradId})`}
          />
          {/* Clean symmetrical inner shadow fold */}
          <path
            d="M17.3 18.8L20.0 13.9L22.7 18.8L20.0 23.2Z"
            fill="#1557B0"
            fillOpacity="0.18"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className="text-[16px] font-semibold leading-6 tracking-tight text-[#1F1F1F]">
          Artha Sarva
        </span>
      )}
    </span>
  );
}
