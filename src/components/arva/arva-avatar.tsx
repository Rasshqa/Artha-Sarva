"use client";

import { useId, useRef } from "react";
import { motion } from "motion/react";
import {
  ArvaAlertLedge,
  ArvaGoldCoin,
  ArvaHologramTablet,
  ArvaLaptop,
  ArvaMedallion,
  ArvaReportPaper,
  ArvaStateEffect,
  ArvaTail,
  ArvaWings,
} from "./arva-props";
import { ARVA_STATE_META, type ArvaState } from "./types";
import {
  useAutonomousBlink,
  usePointerTracking,
  usePrefersReducedMotion,
} from "./use-arva-motion";

const NAVY = "#1B3463";

function Eyes({
  state,
  blinking,
  pupilX,
  pupilY,
  shouldTrack,
}: {
  state: ArvaState;
  blinking: boolean;
  pupilX: ReturnType<typeof usePointerTracking>["pupilX"];
  pupilY: ReturnType<typeof usePointerTracking>["pupilY"];
  shouldTrack: boolean;
}) {
  // Happy curved eyes (closed smile arcs)
  if (state === "success" || state === "thanks" || state === "report_success") {
    return (
      <g stroke={NAVY} strokeWidth="3.6" strokeLinecap="round" fill="none">
        <path d="M 75 79 Q 81 71 87 79" />
        <path d="M 113 79 Q 119 71 125 79" />
      </g>
    );
  }

  // Peaceful downward closed eyes
  if (
    state === "understanding" ||
    state === "report_processing" ||
    state === "sleeping" ||
    blinking
  ) {
    return (
      <g stroke={NAVY} strokeWidth="3.4" strokeLinecap="round" fill="none">
        <path d="M 75 78 Q 81 84 87 78" />
        <path d="M 113 78 Q 119 84 125 78" />
      </g>
    );
  }

  // Surprised wide open eyes for alert
  if (state === "alert") {
    return (
      <motion.g
        data-testid="arva-pupils"
        style={shouldTrack ? { x: pupilX, y: pupilY } : undefined}
      >
        <circle cx="81" cy="79" r="8.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
        <circle cx="81" cy="79" r="4.2" fill={NAVY} />
        <circle cx="83" cy="77" r="1.6" fill="#FFFFFF" />
        <circle cx="119" cy="79" r="8.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
        <circle cx="119" cy="79" r="4.2" fill={NAVY} />
        <circle cx="121" cy="77" r="1.6" fill="#FFFFFF" />
      </motion.g>
    );
  }

  // Standard expressive dark chibi eyes with specular highlights + cursor tracking
  const isLookingDown = state === "processing";
  const offsetY = isLookingDown ? 2.5 : 0;

  return (
    <motion.g
      data-testid="arva-pupils"
      style={shouldTrack ? { x: pupilX, y: pupilY } : undefined}
    >
      <ellipse cx="81" cy={79 + offsetY} rx="6.2" ry="8.2" fill={NAVY} />
      <circle cx="83" cy={75.5 + offsetY} r="2.2" fill="#FFFFFF" />
      <ellipse cx="119" cy={79 + offsetY} rx="6.2" ry="8.2" fill={NAVY} />
      <circle cx="121" cy={75.5 + offsetY} r="2.2" fill="#FFFFFF" />
    </motion.g>
  );
}

function Eyebrows({ state }: { state: ArvaState }) {
  if (state === "validating") {
    return (
      <g stroke={NAVY} strokeWidth="3.2" strokeLinecap="round">
        <line x1="72" y1="65" x2="88" y2="70" />
        <line x1="128" y1="65" x2="112" y2="70" />
      </g>
    );
  }
  if (state === "analyzing") {
    return (
      <g stroke={NAVY} strokeWidth="3.2" strokeLinecap="round">
        <line x1="72" y1="66" x2="88" y2="69" />
        <path d="M 111 66 Q 119 60 128 66" fill="none" />
      </g>
    );
  }
  if (state === "alert") {
    return (
      <g stroke={NAVY} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M 73 64 Q 80 59 87 63" />
        <path d="M 113 63 Q 120 59 127 64" />
      </g>
    );
  }
  return null;
}

function Mouth({ state }: { state: ArvaState }) {
  if (state === "greeting" || state === "success" || state === "presenting") {
    return (
      <g>
        <path
          d="M 92 91 Q 100 102 108 91 Z"
          fill="#E06D75"
          stroke={NAVY}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M 95.5 96.5 Q 100 94.5 104.5 96.5" fill="#F9A8B0" />
      </g>
    );
  }
  if (state === "alert") {
    return (
      <ellipse
        cx="100"
        cy="95"
        rx="5.5"
        ry="7"
        fill="#E06D75"
        stroke={NAVY}
        strokeWidth="2.4"
      />
    );
  }
  if (state === "analyzing") {
    return (
      <path
        d="M 95 94 Q 100 92.5 105 94"
        fill="none"
        stroke={NAVY}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    );
  }
  if (state === "validating") {
    return (
      <path
        d="M 94 94 Q 100 91.5 106 94"
        fill="none"
        stroke={NAVY}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    );
  }
  if (state === "processing" || state === "report_processing") {
    return (
      <path
        d="M 95 93 Q 100 96 105 93"
        fill="none"
        stroke={NAVY}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    );
  }
  // Warm gentle smile (understanding, report_success, thanks, sleeping)
  return (
    <path
      d="M 93 91.5 Q 100 98 107 91.5"
      fill="none"
      stroke={NAVY}
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  );
}

function DragonHead({
  idPrefix,
  state,
  blinking,
  pupilX,
  pupilY,
  headRotate,
  headX,
  shouldTrack,
}: {
  idPrefix: string;
  state: ArvaState;
  blinking: boolean;
  pupilX: ReturnType<typeof usePointerTracking>["pupilX"];
  pupilY: ReturnType<typeof usePointerTracking>["pupilY"];
  headRotate: ReturnType<typeof usePointerTracking>["headRotate"];
  headX: ReturnType<typeof usePointerTracking>["headX"];
  shouldTrack: boolean;
}) {
  const staticTilt =
    state === "analyzing"
      ? -8
      : state === "presenting"
        ? 4
        : state === "processing"
          ? -3
          : state === "report_processing"
            ? 5
            : 0;

  return (
    <motion.g
      style={{
        originX: "50%",
        originY: "75%",
        ...(shouldTrack
          ? { rotate: headRotate, x: headX }
          : { rotate: staticTilt }),
      }}
    >
      {/* Back spiky blue mane / dragon crest behind head */}
      <path
        d="M 60 58 C 46 62 42 74 48 84 C 42 90 48 101 60 100 L 140 100 C 152 101 158 90 152 84 C 158 74 154 62 140 58 C 134 38 118 28 100 32 C 82 28 66 38 60 58 Z"
        fill={`url(#${idPrefix}-blue-dark)`}
        stroke={NAVY}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />

      {/* Side ear-fin accents peeking behind headphones */}
      <path
        d="M 52 72 L 40 66 L 46 80 Z"
        fill="#2B7CF6"
        stroke={NAVY}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M 148 72 L 160 66 L 154 80 Z"
        fill="#2B7CF6"
        stroke={NAVY}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />

      {/* Curved cream-gold horns */}
      <path
        d="M 76 44 C 66 38 56 26 62 16 C 64 13 68 15 68 20 C 69 29 76 34 83 39 Z"
        fill={`url(#${idPrefix}-gold)`}
        stroke={NAVY}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M 124 44 C 134 38 144 26 138 16 C 136 13 132 15 132 20 C 131 29 124 34 117 39 Z"
        fill={`url(#${idPrefix}-gold)`}
        stroke={NAVY}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Headphone arched band */}
      <path
        d="M 55 72 C 55 34 145 34 145 72"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="9.5"
        strokeLinecap="round"
      />
      <path
        d="M 55 72 C 55 34 145 34 145 72"
        fill="none"
        stroke={NAVY}
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <path
        d="M 60 64 C 64 41 136 41 140 64"
        fill="none"
        stroke="#4285F4"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Blue spiky hair tuft on forehead */}
      <path
        d="M 76 44 C 82 28 96 24 103 34 C 110 26 122 30 124 44 C 114 48 106 54 100 58 C 94 54 86 48 76 44 Z"
        fill={`url(#${idPrefix}-blue)`}
        stroke={NAVY}
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Main white rounded chibi face */}
      <path
        d="M 61 72 C 61 52 80 47 100 55 C 120 47 139 52 139 72 C 144 92 128 107 100 107 C 72 107 56 92 61 72 Z"
        fill="#FFFFFF"
        stroke={NAVY}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />

      {/* Subtle forehead blue blaze pointing down gently */}
      <path
        d="M 88 51 Q 100 66 112 51 C 106 49 94 49 88 51 Z"
        fill={`url(#${idPrefix}-blue)`}
      />

      {/* Soft pale-blue blush cheeks */}
      <ellipse cx="73" cy="90" rx="6.5" ry="3.8" fill="#DBEAFE" />
      <ellipse cx="127" cy="90" rx="6.5" ry="3.8" fill="#DBEAFE" />

      {/* Tiny cute snout highlight */}
      <ellipse cx="99.5" cy="87" rx="3.2" ry="1.4" fill="#CBD5E1" opacity="0.55" />

      {/* Left & Right glowing blue headphones earcups */}
      <g>
        <ellipse cx="56" cy="79" rx="10.5" ry="15.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="3.2" />
        <ellipse cx="54.5" cy="79" rx="6.8" ry="11.5" fill={`url(#${idPrefix}-blue)`} stroke={NAVY} strokeWidth="2.2" />
        <ellipse cx="52.5" cy="76" rx="2.2" ry="4.5" fill="#BFDBFE" opacity="0.85" />
      </g>
      <g>
        <ellipse cx="144" cy="79" rx="10.5" ry="15.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="3.2" />
        <ellipse cx="145.5" cy="79" rx="6.8" ry="11.5" fill={`url(#${idPrefix}-blue)`} stroke={NAVY} strokeWidth="2.2" />
        <ellipse cx="147.5" cy="76" rx="2.2" ry="4.5" fill="#BFDBFE" opacity="0.85" />
      </g>

      <Eyebrows state={state} />
      <Eyes
        state={state}
        blinking={blinking}
        pupilX={pupilX}
        pupilY={pupilY}
        shouldTrack={shouldTrack}
      />
      <Mouth state={state} />
    </motion.g>
  );
}

export interface ArvaAvatarProps {
  state: ArvaState;
  size?: number;
  interactive?: boolean;
  className?: string;
}

export function ArvaAvatar({
  state,
  size = 120,
  interactive = true,
  className = "",
}: ArvaAvatarProps) {
  const rawId = useId();
  const idPrefix = `arva-${rawId.replace(/:/g, "")}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const shouldAnimate = !prefersReducedMotion;

  const canTrackEyes =
    interactive &&
    shouldAnimate &&
    state !== "sleeping" &&
    state !== "understanding" &&
    state !== "report_processing" &&
    state !== "success" &&
    state !== "thanks" &&
    state !== "report_success";

  const canBlink =
    shouldAnimate &&
    state !== "sleeping" &&
    state !== "understanding" &&
    state !== "report_processing" &&
    state !== "success" &&
    state !== "thanks" &&
    state !== "report_success";

  const { pupilX, pupilY, headRotate, headX } = usePointerTracking(
    svgRef,
    canTrackEyes,
  );
  const blinking = useAutonomousBlink(canBlink);

  const meta = ARVA_STATE_META[state];
  const isSleeping = state === "sleeping";
  const isJumping = state === "success";

  // Sleeping curled-up dragon composition matching reference
  if (isSleeping) {
    return (
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`Arva: ${meta.label}`}
        data-arva-state={state}
        data-arva-symbol="$"
        data-arva-reduced-motion={prefersReducedMotion ? "true" : "false"}
        className={`select-none overflow-visible ${className}`}
      >
        <defs>
          <linearGradient id={`${idPrefix}-blue`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="100%" stopColor="#1A73E8" />
          </linearGradient>
          <linearGradient id={`${idPrefix}-blue-dark`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2B7CF6" />
            <stop offset="100%" stopColor="#1557B0" />
          </linearGradient>
          <linearGradient id={`${idPrefix}-gold`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="100" cy="162" rx="68" ry="12" fill="#D3E3FD" opacity="0.65" />

        <motion.g
          animate={shouldAnimate ? { scaleY: [1, 1.028, 1] } : undefined}
          transition={
            shouldAnimate
              ? { duration: 3.8, repeat: Infinity, ease: "easeInOut" }
              : undefined
          }
          style={{ originX: "50%", originY: "80%" }}
        >
          {/* Curled sleeping tail */}
          <path
            d="M 134 148 C 168 148 176 122 162 110 C 156 105 148 112 152 120 C 156 128 148 136 132 134 Z"
            fill={`url(#${idPrefix}-blue)`}
            stroke={NAVY}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M 157 109 C 155 96 167 92 170 102 C 172 109 166 116 158 115 Z"
            fill={`url(#${idPrefix}-gold)`}
            stroke={NAVY}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />

          {/* Sleeping back torso + white belly band */}
          <ellipse
            cx="112"
            cy="140"
            rx="44"
            ry="23"
            fill="#FFFFFF"
            stroke={NAVY}
            strokeWidth="3.4"
          />
          <path
            d="M 88 121 C 102 112 132 112 146 124 L 142 158 L 86 158 Z"
            fill={`url(#${idPrefix}-blue)`}
            stroke={NAVY}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M 110 116 L 122 116 L 118 158 L 106 158 Z"
            fill="#FFFFFF"
            stroke={NAVY}
            strokeWidth="2.2"
          />

          {/* Tiny sleeping tucked wing */}
          <path
            d="M 108 122 C 122 100 144 102 150 118 C 142 118 136 124 134 130 C 124 126 116 128 108 122 Z"
            fill="#4285F4"
            stroke={NAVY}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Resting front paws under chin */}
          <ellipse cx="48" cy="154" rx="18" ry="10" fill="#FFFFFF" stroke={NAVY} strokeWidth="3.2" />
          <ellipse cx="80" cy="155" rx="17" ry="10" fill="#FFFFFF" stroke={NAVY} strokeWidth="3.2" />

          {/* Tilted sleeping head */}
          <g transform="translate(-26, 48) scale(0.92)">
            <DragonHead
              idPrefix={idPrefix}
              state="sleeping"
              blinking={false}
              pupilX={pupilX}
              pupilY={pupilY}
              headRotate={headRotate}
              headX={headX}
              shouldTrack={false}
            />
          </g>

          {/* Subtle gold $ medallion peeking under sleeping chin */}
          <ArvaMedallion cx={86} cy={149} r={8.5} withLanyard={false} idPrefix={idPrefix} />
        </motion.g>

        <ArvaStateEffect state="sleeping" shouldAnimate={shouldAnimate} />
      </svg>
    );
  }

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Arva: ${meta.label}`}
      data-arva-state={state}
      data-arva-symbol="$"
      data-arva-reduced-motion={prefersReducedMotion ? "true" : "false"}
      className={`select-none overflow-visible ${className}`}
    >
      <defs>
        <linearGradient id={`${idPrefix}-blue`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="100%" stopColor="#1A73E8" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-blue-dark`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2B7CF6" />
          <stop offset="100%" stopColor="#1557B0" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="60%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={`${idPrefix}-laptop`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <ellipse
        cx="100"
        cy={isJumping ? 182 : 173}
        rx={isJumping ? 38 : 48}
        ry={isJumping ? 7 : 10}
        fill="#D3E3FD"
        opacity="0.7"
      />

      <motion.g
        animate={
          shouldAnimate
            ? isJumping
              ? { y: [0, -7, 0], scaleY: [1, 1.02, 1] }
              : { y: [0, -2.5, 0], scaleY: [1, 1.015, 1] }
            : undefined
        }
        transition={
          shouldAnimate
            ? {
                duration: isJumping ? 1.2 : 3.2,
                repeat: Infinity,
                ease: "easeInOut",
              }
            : undefined
        }
        style={{ originX: "50%", originY: "90%" }}
      >
        {/* Back tail & wings (hidden behind ledge in alert pose cleanly) */}
        {state !== "alert" && (
          <>
            <ArvaTail idPrefix={idPrefix} shouldAnimate={shouldAnimate} />
            <ArvaWings idPrefix={idPrefix} shouldAnimate={shouldAnimate} />
          </>
        )}

        {/* Legs / feet (varying per pose) */}
        {state !== "alert" && state !== "processing" && state !== "report_processing" && (
          <g>
            {/* Left leg */}
            <path
              d={
                isJumping
                  ? "M 78 144 C 66 150 62 162 72 168 L 88 164 L 90 144 Z"
                  : state === "thanks"
                    ? "M 74 148 C 58 152 54 166 68 172 L 86 168 Z"
                    : "M 78 146 C 70 156 68 168 78 172 L 94 170 L 94 146 Z"
              }
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            {/* Right leg */}
            <path
              d={
                isJumping
                  ? "M 122 144 C 134 150 138 162 128 168 L 112 164 L 110 144 Z"
                  : state === "thanks"
                    ? "M 126 148 C 142 152 146 166 132 172 L 114 168 Z"
                    : "M 122 146 C 130 156 132 168 122 172 L 106 170 L 106 146 Z"
              }
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            {/* Blue ankle cuffs */}
            <ellipse cx={isJumping ? 76 : 82} cy={isJumping ? 155 : 162} rx="7" ry="4" fill="#2B7CF6" />
            <ellipse cx={isJumping ? 124 : 118} cy={isJumping ? 155 : 162} rx="7" ry="4" fill="#2B7CF6" />
          </g>
        )}

        {/* Torso */}
        <path
          d="M 74 102 C 62 118 62 148 80 156 L 120 156 C 138 148 138 118 126 102 Z"
          fill={`url(#${idPrefix}-blue)`}
          stroke={NAVY}
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        {/* White belly */}
        <ellipse cx="100" cy="134" rx="22" ry="20" fill="#FFFFFF" />

        {/* Gold $ Lanyard Medallion on chest (except hidden behind coin/report/laptop) */}
        {state !== "thanks" && state !== "report_success" && state !== "understanding" && (
          <ArvaMedallion idPrefix={idPrefix} />
        )}

        {/* Pose-specific Arms */}
        {state === "greeting" && (
          <g>
            {/* Raised waving left paw */}
            <motion.g
              style={{ originX: "70px", originY: "110px" }}
              animate={shouldAnimate ? { rotate: [-6, 10, -6] } : undefined}
              transition={
                shouldAnimate
                  ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                  : undefined
              }
            >
              <path
                d="M 74 114 C 54 108 42 94 46 80 C 49 71 60 72 64 81 L 78 104 Z"
                fill="#FFFFFF"
                stroke={NAVY}
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path d="M 55 86 Q 60 89 65 86" stroke="#2B7CF6" strokeWidth="5.5" strokeLinecap="round" />
            </motion.g>
            {/* Relaxed right paw */}
            <path
              d="M 126 112 C 142 120 148 136 138 144 C 130 148 124 140 122 128 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {state === "success" && (
          <g>
            <path
              d="M 74 112 C 54 102 42 84 48 70 C 52 63 62 66 66 76 L 78 102 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 126 112 C 146 102 158 84 152 70 C 148 63 138 66 134 76 L 122 102 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {state === "analyzing" && (
          <g>
            {/* Right paw raised thoughtfully to chin */}
            <path
              d="M 76 116 C 64 110 68 96 86 98 L 90 112 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 126 114 C 142 124 146 140 134 146 C 126 148 122 138 122 128 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {state === "understanding" && (
          <g>
            <ArvaMedallion cx={100} cy={128} r={10} idPrefix={idPrefix} />
            {/* Clasped serene paws in prayer/understanding gesture */}
            <path
              d="M 72 114 C 66 126 78 134 94 126 L 94 116 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 128 114 C 134 126 122 134 106 126 L 106 116 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <ellipse cx="100" cy="120" rx="8" ry="12" fill="#FFFFFF" stroke={NAVY} strokeWidth="2.8" />
          </g>
        )}

        {state === "validating" && (
          <g>
            {/* Arms firmly crossed over chest */}
            <path
              d="M 68 116 C 72 110 118 110 128 124 C 132 134 120 140 108 134 L 74 126 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 132 116 C 126 110 82 114 72 128 C 68 136 80 142 94 134 L 126 126 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {state === "presenting" && (
          <g>
            <path
              d="M 74 114 C 60 124 58 140 72 144 C 80 144 82 134 80 124 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 124 114 C 138 118 146 112 148 122 C 148 130 134 134 122 126 Z"
              fill="#FFFFFF"
              stroke={NAVY}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Dragon Head */}
        <DragonHead
          idPrefix={idPrefix}
          state={state}
          blinking={blinking}
          pupilX={pupilX}
          pupilY={pupilY}
          headRotate={headRotate}
          headX={headX}
          shouldTrack={canTrackEyes}
        />

        {/* Foreground State Props */}
        {state === "processing" && <ArvaLaptop idPrefix={idPrefix} />}
        {state === "report_processing" && <ArvaLaptop angled idPrefix={idPrefix} />}
        {state === "report_success" && (
          <g>
            <ArvaReportPaper />
            {/* Small paws gripping paper sides */}
            <ellipse cx="69" cy="138" rx="9" ry="7.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="2.8" />
            <ellipse cx="123" cy="131" rx="9" ry="7.5" fill="#FFFFFF" stroke={NAVY} strokeWidth="2.8" />
          </g>
        )}
        {state === "presenting" && <ArvaHologramTablet shouldAnimate={shouldAnimate} />}
        {state === "thanks" && (
          <g>
            <ArvaGoldCoin cx={98} cy={138} r={22} idPrefix={idPrefix} />
            {/* Cute paws hugging the $ coin */}
            <ellipse cx="75" cy="140" rx="10" ry="8" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
            <ellipse cx="121" cy="140" rx="10" ry="8" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
          </g>
        )}
        {state === "alert" && (
          <g>
            <ArvaAlertLedge />
            {/* Paws gripping ledge */}
            <ellipse cx="70" cy="136" rx="11" ry="8" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
            <ellipse cx="130" cy="136" rx="11" ry="8" fill="#FFFFFF" stroke={NAVY} strokeWidth="3" />
          </g>
        )}

        {/* Ambient / Emotional effects */}
        <ArvaStateEffect state={state} shouldAnimate={shouldAnimate} />
      </motion.g>
    </svg>
  );
}
