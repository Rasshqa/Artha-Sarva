"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MotionConfig } from "motion/react";
import { useEntityWorkspace } from "@/components/entity-context";
import {
  ARVA_COACHING_TIPS,
  ARVA_IDLE_SLEEP_MS,
  ARVA_STATE_META,
  resolveBaselineArvaState,
  type ArvaState,
} from "./types";
import { useIdleSleep } from "./use-arva-motion";

export interface ArvaCoachingAction {
  label: string;
  href: string;
}

export interface ArvaCoachingBubble {
  title: string;
  message: string;
  action?: ArvaCoachingAction;
}

interface ArvaContextValue {
  state: ArvaState;
  stateLabel: string;
  isSleeping: boolean;
  chatOpen: boolean;
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  coachingOpen: boolean;
  coaching: ArvaCoachingBubble | null;
  triggerReaction: (
    nextState: ArvaState,
    options?: {
      durationMs?: number;
      bubble?: ArvaCoachingBubble;
    },
  ) => void;
  setActivityState: (nextState: ArvaState | null) => void;
  setAmbientOverride: (nextState: ArvaState | null) => void;
  handleCompanionClick: () => void;
  dismissCoaching: () => void;
}

const ArvaContext = createContext<ArvaContextValue | null>(null);

export function ArvaProvider({
  children,
  idleTimeoutMs = ARVA_IDLE_SLEEP_MS,
}: {
  children: ReactNode;
  idleTimeoutMs?: number;
}) {
  const { context } = useEntityWorkspace();
  const pendingApprovalCount = context?.pendingApprovalCount ?? 0;
  const openAnomalyCount = context?.openAnomalyCount ?? 0;

  const [activityState, setActivityStateState] = useState<ArvaState | null>(null);
  const [ambientOverride, setAmbientOverrideState] = useState<ArvaState | null>(null);
  const [reactionState, setReactionState] = useState<ArvaState | null>(null);
  const [isSleeping, setIsSleeping] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [coachingOpen, setCoachingOpen] = useState(false);
  const [coaching, setCoaching] = useState<ArvaCoachingBubble | null>(null);

  const reactionTimerRef = useRef<number | undefined>(undefined);
  const clickToggleRef = useRef(0);
  const tipIndexRef = useRef(0);

  const clearReactionTimer = useCallback(() => {
    if (reactionTimerRef.current !== undefined) {
      window.clearTimeout(reactionTimerRef.current);
      reactionTimerRef.current = undefined;
    }
  }, []);

  useEffect(() => {
    return () => clearReactionTimer();
  }, [clearReactionTimer]);

  const dismissCoaching = useCallback(() => {
    setCoachingOpen(false);
  }, []);

  const openChat = useCallback(() => {
    setIsSleeping(false);
    setChatOpen(true);
  }, []);

  const closeChat = useCallback(() => {
    setChatOpen(false);
    setCoachingOpen(false);
  }, []);

  const toggleChat = useCallback(() => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsSleeping(false);
      } else {
        setCoachingOpen(false);
      }
      return next;
    });
  }, []);

  const triggerReaction = useCallback(
    (
      nextState: ArvaState,
      options?: { durationMs?: number; bubble?: ArvaCoachingBubble },
    ) => {
      clearReactionTimer();
      setIsSleeping(false);
      setReactionState(nextState);
      if (options?.bubble) {
        setCoaching(options.bubble);
        setCoachingOpen(true);
      }
      const durationMs = options?.durationMs ?? 4000;
      reactionTimerRef.current = window.setTimeout(() => {
        setReactionState(null);
      }, durationMs);
    },
    [clearReactionTimer],
  );

  const setActivityState = useCallback((nextState: ArvaState | null) => {
    if (nextState) {
      setIsSleeping(false);
    }
    setActivityStateState(nextState);
  }, []);

  const setAmbientOverride = useCallback((nextState: ArvaState | null) => {
    setAmbientOverrideState(nextState);
  }, []);

  const handleSleep = useCallback(() => {
    if (!activityState && !reactionState && !coachingOpen) {
      setIsSleeping(true);
    }
  }, [activityState, coachingOpen, reactionState]);

  const handleWake = useCallback(() => {
    setIsSleeping(false);
  }, []);

  useIdleSleep({
    timeoutMs: idleTimeoutMs,
    enabled: true,
    onSleep: handleSleep,
    onWake: handleWake,
  });

  const handleCompanionClick = useCallback(() => {
    setIsSleeping(false);
    const nextBubble: ArvaCoachingBubble =
      pendingApprovalCount > 0
        ? {
            title: "Pengingat Gerbang Persetujuan",
            message: `Ada ${pendingApprovalCount} pengajuan menunggu keputusan Anda sebelum masuk ke Buku Besar.`,
            action: { label: "Buka Persetujuan", href: "/gerbang-persetujuan" },
          }
        : openAnomalyCount > 0
          ? {
              title: "Ada Anomali Terbuka",
              message: `Arva menemukan ${openAnomalyCount} Anomali terbuka yang perlu ditinjau agar laporan tetap akurat.`,
              action: { label: "Cek Anomali", href: "/rekonsiliasi-anomali" },
            }
          : (() => {
              const tip = ARVA_COACHING_TIPS[tipIndexRef.current % ARVA_COACHING_TIPS.length];
              tipIndexRef.current += 1;
              return { title: tip.title, message: tip.body };
            })();

    const playfulState: ArvaState =
      clickToggleRef.current % 2 === 0 ? "thanks" : "greeting";
    clickToggleRef.current += 1;

    setChatOpen(true);
    triggerReaction(playfulState, {
      durationMs: 4200,
      bubble: nextBubble,
    });
  }, [openAnomalyCount, pendingApprovalCount, triggerReaction]);

  const state: ArvaState = useMemo(() => {
    if (reactionState) return reactionState;
    if (activityState) return activityState;
    if (isSleeping) return "sleeping";
    return resolveBaselineArvaState({
      pendingApprovalCount,
      openAnomalyCount,
      ambientOverride,
    });
  }, [
    activityState,
    ambientOverride,
    isSleeping,
    openAnomalyCount,
    pendingApprovalCount,
    reactionState,
  ]);

  const value = useMemo<ArvaContextValue>(
    () => ({
      state,
      stateLabel: ARVA_STATE_META[state].label,
      isSleeping,
      chatOpen,
      openChat,
      closeChat,
      toggleChat,
      coachingOpen,
      coaching,
      triggerReaction,
      setActivityState,
      setAmbientOverride,
      handleCompanionClick,
      dismissCoaching,
    }),
    [
      chatOpen,
      closeChat,
      coaching,
      coachingOpen,
      dismissCoaching,
      handleCompanionClick,
      isSleeping,
      openChat,
      setActivityState,
      setAmbientOverride,
      state,
      toggleChat,
      triggerReaction,
    ],
  );

  return (
    <MotionConfig reducedMotion="user">
      <ArvaContext.Provider value={value}>{children}</ArvaContext.Provider>
    </MotionConfig>
  );
}

export function useArva(): ArvaContextValue {
  const ctx = useContext(ArvaContext);
  if (!ctx) {
    throw new Error("useArva harus digunakan di dalam ArvaProvider");
  }
  return ctx;
}

export function useArvaOptional(): ArvaContextValue | null {
  return useContext(ArvaContext);
}
