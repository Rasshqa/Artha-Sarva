"use client";

import { motion } from "motion/react";

const NAVY = "#1B3463";

export function ArvaMedallion({
  cx = 100,
  cy = 123,
  r = 12.5,
  withLanyard = true,
  idPrefix,
}: {
  cx?: number;
  cy?: number;
  r?: number;
  withLanyard?: boolean;
  idPrefix: string;
}) {
  return (
    <g data-testid="arva-medallion">
      {withLanyard && (
        <path
          d={`M ${cx - 17} ${cy - 22} Q ${cx - 7} ${cy - 6} ${cx - 2} ${cy - r + 2} M ${cx + 17} ${cy - 22} Q ${cx + 7} ${cy - 6} ${cx + 2} ${cy - r + 2}`}
          stroke="#1A73E8"
          strokeWidth="4.2"
          strokeLinecap="round"
          fill="none"
        />
      )}
      {withLanyard && (
        <path
          d={`M ${cx - 17} ${cy - 22} Q ${cx - 7} ${cy - 6} ${cx - 2} ${cy - r + 2} M ${cx + 17} ${cy - 22} Q ${cx + 7} ${cy - 6} ${cx + 2} ${cy - r + 2}`}
          stroke={NAVY}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.45"
          fill="none"
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={`url(#${idPrefix}-gold)`}
        stroke={NAVY}
        strokeWidth="2.8"
      />
      <circle
        cx={cx}
        cy={cy}
        r={r - 3.1}
        fill="none"
        stroke="#F59E0B"
        strokeWidth="1.4"
      />
      <text
        data-testid="arva-medallion-symbol"
        x={cx}
        y={cy + 4.8}
        textAnchor="middle"
        fontSize={r * 1.18}
        fontWeight="800"
        fill="#FFFFFF"
        stroke="#B45309"
        strokeWidth="0.9"
        paintOrder="stroke fill"
        fontFamily="Roboto, system-ui, sans-serif"
      >
        $
      </text>
    </g>
  );
}

export function ArvaGoldCoin({
  cx = 92,
  cy = 136,
  r = 21,
  idPrefix,
}: {
  cx?: number;
  cy?: number;
  r?: number;
  idPrefix: string;
}) {
  return (
    <g data-testid="arva-prop-coin">
      <ellipse
        cx={cx + 2.5}
        cy={cy + 1.5}
        rx={r}
        ry={r}
        fill="#D97706"
        stroke={NAVY}
        strokeWidth="3.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={`url(#${idPrefix}-gold)`}
        stroke={NAVY}
        strokeWidth="3.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={r - 4.6}
        fill="none"
        stroke="#D97706"
        strokeWidth="1.8"
        strokeOpacity="0.6"
      />
      <path
        d={`M ${cx - 10} ${cy - 10} Q ${cx - 4} ${cy - 14} ${cx + 3} ${cy - 13}`}
        stroke="#FFF8DB"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <text
        data-testid="arva-coin-symbol"
        x={cx}
        y={cy + 8.5}
        textAnchor="middle"
        fontSize="26"
        fontWeight="800"
        fill="#FFFFFF"
        stroke="#B45309"
        strokeWidth="1.4"
        paintOrder="stroke fill"
        fontFamily="Roboto, system-ui, sans-serif"
      >
        $
      </text>
    </g>
  );
}

export function ArvaLaptop({
  angled = false,
  idPrefix,
}: {
  angled?: boolean;
  idPrefix: string;
}) {
  if (angled) {
    return (
      <g data-testid="arva-prop-laptop" transform="translate(88, 120)">
        <path
          d="M 4 46 L 66 46 L 78 52 L 10 52 Z"
          fill="#64748B"
          stroke={NAVY}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M 18 6 Q 19 2 24 2 L 66 2 Q 70 2 69 7 L 60 46 L 12 46 Z"
          fill={`url(#${idPrefix}-laptop)`}
          stroke={NAVY}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Tiny geometric A mark on laptop lid */}
        <path
          d="M 42 15 L 50 32 L 45.5 32 L 42 24.5 L 38.5 32 L 34 32 Z"
          fill="#E8F0FE"
        />
      </g>
    );
  }

  return (
    <g data-testid="arva-prop-laptop" transform="translate(56, 120)">
      <path
        d="M 2 48 L 86 48 L 78 54 L 10 54 Z"
        fill="#64748B"
        stroke={NAVY}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M 6 6 Q 6 2 11 2 L 73 2 Q 78 2 78 7 L 82 48 L 2 48 Z"
        fill={`url(#${idPrefix}-laptop)`}
        stroke={NAVY}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Tiny geometric A mark on laptop lid */}
      <path
        d="M 42 15 L 52 34 L 46.8 34 L 42 24.8 L 37.2 34 L 32 34 Z"
        fill="#E8F0FE"
      />
    </g>
  );
}

export function ArvaReportPaper() {
  return (
    <g data-testid="arva-prop-report" transform="translate(65, 110) rotate(-7 32 34)">
      <rect
        x="4"
        y="4"
        width="54"
        height="64"
        rx="7"
        fill="#FFFFFF"
        stroke={NAVY}
        strokeWidth="3"
      />
      <line x1="14" y1="18" x2="46" y2="18" stroke="#93C5FD" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="14" y1="28" x2="46" y2="28" stroke="#93C5FD" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="14" y1="38" x2="36" y2="38" stroke="#BFDBFE" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="14" y1="48" x2="31" y2="48" stroke="#BFDBFE" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="43" cy="51" r="10.5" fill="#1A73E8" stroke={NAVY} strokeWidth="2.4" />
      <path
        d="M 38.5 51 L 41.8 54.4 L 48 47.6"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function ArvaHologramTablet({
  shouldAnimate,
}: {
  shouldAnimate: boolean;
}) {
  return (
    <g transform="translate(124, 86) rotate(-7 34 34)">
      <motion.g
        data-testid="arva-prop-tablet"
        initial={false}
        animate={shouldAnimate ? { y: [0, -2.5, 0] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <rect
          x="2"
          y="4"
          width="64"
          height="58"
          rx="10"
          fill="#E8F0FE"
          fillOpacity="0.95"
          stroke="#4285F4"
          strokeWidth="2.6"
        />
        <rect x="13" y="38" width="9" height="14" rx="2.5" fill="#6BA5F9" />
        <rect x="27" y="29" width="9" height="23" rx="2.5" fill="#4285F4" />
        <rect x="41" y="20" width="9" height="32" rx="2.5" fill="#1A73E8" />
        <path
          d="M 14 27 Q 31 24 47 13"
          fill="none"
          stroke="#0B57D0"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M 40 12.5 L 48 12.5 L 46.5 20.5"
          fill="none"
          stroke="#0B57D0"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="57" cy="10" r="2.2" fill="#8AB4F8" />
      </motion.g>
    </g>
  );
}

export function ArvaAlertLedge() {
  return (
    <g data-testid="arva-prop-alert-ledge">
      <rect
        x="24"
        y="138"
        width="152"
        height="40"
        rx="14"
        fill="#E8F0FE"
        stroke="#8AB4F8"
        strokeWidth="2.4"
      />
      <line
        x1="34"
        y1="145"
        x2="166"
        y2="145"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </g>
  );
}

export function ArvaWings({
  idPrefix,
  shouldAnimate,
  leftTransform = "translate(52, 114)",
  rightTransform = "translate(148, 114)",
  showRight = true,
  showLeft = true,
}: {
  idPrefix: string;
  shouldAnimate: boolean;
  leftTransform?: string;
  rightTransform?: string;
  showRight?: boolean;
  showLeft?: boolean;
}) {
  return (
    <g>
      {showLeft && (
        <g transform={leftTransform}>
          <motion.g
            style={{ originX: "100%", originY: "50%" }}
            animate={shouldAnimate ? { rotate: [0, -7, 0] } : undefined}
            transition={
              shouldAnimate
                ? { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
                : undefined
            }
          >
            <path
              d="M 2 2 C -16 -18 -40 -14 -48 2 C -38 2 -32 8 -28 16 C -20 12 -14 14 -10 22 C -4 14 2 10 8 8 Z"
              fill={`url(#${idPrefix}-blue)`}
              stroke={NAVY}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M -4 4 C -16 -8 -32 -6 -38 4 C -30 4 -24 8 -21 14 C -15 10 -9 10 -5 16 Z"
              fill="#7BB3F7"
            />
          </motion.g>
        </g>
      )}
      {showRight && (
        <g transform={rightTransform}>
          <motion.g
            style={{ originX: "0%", originY: "50%" }}
            animate={shouldAnimate ? { rotate: [0, 7, 0] } : undefined}
            transition={
              shouldAnimate
                ? { duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: 0.25 }
                : undefined
            }
          >
            <path
              d="M -2 2 C 16 -18 40 -14 48 2 C 38 2 32 8 28 16 C 20 12 14 14 10 22 C 4 14 -2 10 -8 8 Z"
              fill={`url(#${idPrefix}-blue)`}
              stroke={NAVY}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M 4 4 C 16 -8 32 -6 38 4 C 30 4 24 8 21 14 C 15 10 9 10 5 16 Z"
              fill="#7BB3F7"
            />
          </motion.g>
        </g>
      )}
    </g>
  );
}

export function ArvaTail({
  idPrefix,
  shouldAnimate,
  x = 128,
  y = 148,
}: {
  idPrefix: string;
  shouldAnimate: boolean;
  x?: number;
  y?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <motion.g
        style={{ originX: "0%", originY: "50%" }}
        animate={shouldAnimate ? { rotate: [-4, 6, -4] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.6, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <path
          d="M 0 0 C 20 2 34 -6 38 -24 C 38 -32 32 -32 28 -25 C 24 -14 14 -8 -2 -10 Z"
          fill={`url(#${idPrefix}-blue)`}
          stroke={NAVY}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M 33 -23 C 30 -36 39 -44 45 -35 C 49 -29 44 -20 36 -19 Z"
          fill={`url(#${idPrefix}-gold)`}
          stroke={NAVY}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </motion.g>
    </g>
  );
}

export function ArvaStateEffect({
  state,
  shouldAnimate,
}: {
  state: string;
  shouldAnimate: boolean;
}) {
  if (state === "greeting" || state === "processing") {
    return (
      <motion.g
        data-testid="arva-effect-ticks"
        animate={shouldAnimate ? { opacity: [0.65, 1, 0.65], y: [0, -2, 0] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 1.9, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <line x1="25" y1="62" x2="36" y2="71" stroke="#2B7CF6" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="36" y1="47" x2="43" y2="60" stroke="#2B7CF6" strokeWidth="4.2" strokeLinecap="round" />
      </motion.g>
    );
  }

  if (state === "report_processing") {
    const dots = [0, 45, 90, 135, 180, 225, 270, 315];
    return (
      <motion.g
        data-testid="arva-effect-spinner"
        transform="translate(160, 62)"
        animate={shouldAnimate ? { rotate: 360 } : undefined}
        transition={
          shouldAnimate
            ? { duration: 3.2, repeat: Infinity, ease: "linear" }
            : undefined
        }
      >
        {dots.map((deg, idx) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={Math.cos(rad) * 14}
              cy={Math.sin(rad) * 14}
              r={2.1 + (idx / dots.length) * 1.6}
              fill="#4285F4"
              opacity={0.35 + (idx / dots.length) * 0.65}
            />
          );
        })}
      </motion.g>
    );
  }

  if (state === "analyzing") {
    return (
      <motion.text
        data-testid="arva-effect-question"
        x="16"
        y="66"
        fontSize="40"
        fontWeight="800"
        fill="#2B7CF6"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        paintOrder="stroke fill"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        animate={shouldAnimate ? { y: [0, -4, 0], rotate: [-6, 3, -6] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        ?
      </motion.text>
    );
  }

  if (state === "understanding") {
    return (
      <motion.g
        data-testid="arva-effect-aura"
        fill="none"
        stroke="#6BA5F9"
        strokeWidth="3"
        strokeLinecap="round"
        animate={shouldAnimate ? { opacity: [0.45, 0.95, 0.45], scale: [0.97, 1.03, 0.97] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.6, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
        style={{ originX: "50%", originY: "50%" }}
      >
        <path d="M 32 52 Q 12 88 26 126" />
        <path d="M 20 44 Q -2 88 15 134" strokeOpacity="0.65" />
        <path d="M 168 52 Q 188 88 174 126" />
        <path d="M 180 44 Q 202 88 185 134" strokeOpacity="0.65" />
      </motion.g>
    );
  }

  if (state === "report_success" || state === "validating") {
    const color = state === "report_success" ? "#FBBF24" : "#6BA5F9";
    return (
      <motion.g
        data-testid="arva-effect-sparkles"
        animate={shouldAnimate ? { scale: [0.92, 1.08, 0.92], opacity: [0.75, 1, 0.75] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.1, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <path
          d={
            state === "report_success"
              ? "M 38 50 L 41 59 L 50 62 L 41 65 L 38 74 L 35 65 L 26 62 L 35 59 Z"
              : "M 162 70 L 164.5 76 L 171 78.5 L 164.5 81 L 162 87 L 159.5 81 L 153 78.5 L 159.5 76 Z"
          }
          fill={color}
        />
        <path
          d={
            state === "report_success"
              ? "M 50 78 L 52 83 L 57 85 L 52 87 L 50 92 L 48 87 L 43 85 L 48 83 Z"
              : "M 150 94 L 151.5 98 L 156 99.5 L 151.5 101 L 150 105 L 148.5 101 L 144 99.5 L 148.5 98 Z"
          }
          fill={color}
          opacity="0.85"
        />
      </motion.g>
    );
  }

  if (state === "success") {
    return (
      <motion.g
        data-testid="arva-effect-rays"
        animate={shouldAnimate ? { scale: [0.94, 1.08, 0.94], opacity: [0.75, 1, 0.75] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
        style={{ originX: "50%", originY: "40%" }}
      >
        <line x1="36" y1="36" x2="48" y2="49" stroke="#FBBF24" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="56" y1="22" x2="62" y2="36" stroke="#FCD34D" strokeWidth="4" strokeLinecap="round" />
        <line x1="164" y1="36" x2="152" y2="49" stroke="#FBBF24" strokeWidth="4.5" strokeLinecap="round" />
        <line x1="144" y1="22" x2="138" y2="36" stroke="#FCD34D" strokeWidth="4" strokeLinecap="round" />
      </motion.g>
    );
  }

  if (state === "thanks") {
    return (
      <motion.g
        data-testid="arva-effect-hearts"
        animate={shouldAnimate ? { y: [0, -5, 0] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 2.0, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <path
          d="M 42 52 C 38 45 27 46 27 56 C 27 64 42 73 42 73 C 42 73 57 64 57 56 C 57 46 46 45 42 52 Z"
          fill="#F472B6"
          stroke={NAVY}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M 59 80 C 56 75 49 76 49 82 C 49 87 59 93 59 93 C 59 93 69 87 69 82 C 69 76 62 75 59 80 Z"
          fill="#FB7185"
          stroke={NAVY}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </motion.g>
    );
  }

  if (state === "alert") {
    return (
      <motion.g
        data-testid="arva-effect-alert"
        animate={shouldAnimate ? { opacity: [0.7, 1, 0.7], x: [0, -1.5, 0] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 1.0, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <line x1="28" y1="62" x2="41" y2="71" stroke="#F9AB00" strokeWidth="4.6" strokeLinecap="round" />
        <line x1="41" y1="47" x2="48" y2="61" stroke="#FBBF24" strokeWidth="4.2" strokeLinecap="round" />
      </motion.g>
    );
  }

  if (state === "sleeping") {
    return (
      <motion.g
        data-testid="arva-effect-zzz"
        fill="#2B7CF6"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        fontWeight="800"
        animate={shouldAnimate ? { y: [0, -6, 0], opacity: [0.65, 1, 0.65] } : undefined}
        transition={
          shouldAnimate
            ? { duration: 3.0, repeat: Infinity, ease: "easeInOut" }
            : undefined
        }
      >
        <text x="128" y="68" fontSize="16">Z</text>
        <text x="142" y="54" fontSize="20">Z</text>
        <text x="158" y="40" fontSize="24">Z</text>
      </motion.g>
    );
  }

  return null;
}
