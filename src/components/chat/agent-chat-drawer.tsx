"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Send,
  X,
} from "lucide-react";
import { ArvaAvatar, useArva } from "@/components/arva";
import { useEntityWorkspace } from "@/components/entity-context";
import type {
  AgentChatStreamEvent,
  AgentConversationMessage,
  AgentConversationSummary,
  ApprovalRequest,
} from "@/types/domain";
import { ComposerFileChips } from "./chat-attachment-preview";
import { ChatMessageItem } from "./chat-message-item";
import type { LiveChatToolItem } from "./chat-tool-chips";
import {
  CHAT_STARTER_PROMPTS,
  CONVERSATION_UPDATED_EVENT,
  mapToolToArvaState,
  notifyConversationUpdated,
  resolveRouteLabel,
} from "./types";

function getActiveThreadStorageKey(entityId: string): string {
  return `artha-sarva:active-chat:${entityId}`;
}

export function AgentChatDrawer() {
  const pathname = usePathname();
  const { activeEntityId, context, refreshContext } = useEntityWorkspace();
  const {
    state: arvaState,
    stateLabel,
    chatOpen,
    closeChat,
    coachingOpen,
    coaching,
    dismissCoaching,
    setActivityState,
    triggerReaction,
  } = useArva();

  const [threads, setThreads] = useState<AgentConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentConversationMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputText, setInputText] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [streamingAssistantId, setStreamingAssistantId] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState("");
  const [streamingPlan, setStreamingPlan] = useState<string[]>([]);
  const [streamingTools, setStreamingTools] = useState<LiveChatToolItem[]>([]);
  const [streamingApprovals, setStreamingApprovals] = useState<ApprovalRequest[]>([]);
  const [streamingMode, setStreamingMode] = useState<"LIVE" | "STUB">("STUB");
  const [streamingModelId, setStreamingModelId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const prevChatOpenRef = useRef(false);
  const activeConversationIdRef = useRef<string | null>(null);
  activeConversationIdRef.current = activeConversationId;
  const activePeriod = context?.periods[0] ?? null;

  const loadConversationDetail = useCallback(
    async (entityId: string, conversationId: string) => {
      setLoadingThread(true);
      try {
        const res = await fetch(
          `/api/entities/${entityId}/conversations/${conversationId}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          if (res.status === 404) {
            setActiveConversationId(null);
            setMessages([]);
          }
          return;
        }
        const data = (await res.json()) as {
          conversation: AgentConversationSummary;
          messages: AgentConversationMessage[];
        };
        setMessages(data.messages ?? []);
        setActiveConversationId(data.conversation.id);
        setThreads((prev) => [
          data.conversation,
          ...prev.filter((t) => t.id !== data.conversation.id),
        ]);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            getActiveThreadStorageKey(entityId),
            data.conversation.id,
          );
        }
      } catch {
        // Non-blocking thread fetch error
      } finally {
        setLoadingThread(false);
      }
    },
    [],
  );

  const fetchThreads = useCallback(
    async (entityId: string, preferredId?: string | null) => {
      if (!entityId) return;
      try {
        const res = await fetch(`/api/entities/${entityId}/conversations?limit=25`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          conversations?: AgentConversationSummary[];
        };
        const fetched = data.conversations ?? [];
        setThreads(fetched);

        const storedId =
          typeof window !== "undefined"
            ? window.localStorage.getItem(getActiveThreadStorageKey(entityId))
            : null;
        const targetId =
          (preferredId && fetched.some((t) => t.id === preferredId)
            ? preferredId
            : null) ??
          (storedId && fetched.some((t) => t.id === storedId) ? storedId : null) ??
          fetched[0]?.id ??
          null;

        if (targetId) {
          await loadConversationDetail(entityId, targetId);
        } else {
          setActiveConversationId(null);
          setMessages([]);
        }
      } catch {
        // Ignore transient network errors on initial open
      }
    },
    [loadConversationDetail],
  );

  // Reset and reload thread when active Entitas changes
  useEffect(() => {
    setThreads([]);
    setActiveConversationId(null);
    setMessages([]);
    setErrorMsg(null);
    setPendingFiles([]);
    if (activeEntityId) {
      void fetchThreads(activeEntityId);
    }
  }, [activeEntityId, fetchThreads]);

  // Refresh when drawer transitions from closed -> open
  useEffect(() => {
    const justOpened = chatOpen && !prevChatOpenRef.current;
    prevChatOpenRef.current = chatOpen;
    if (justOpened && activeEntityId && !sending) {
      void fetchThreads(activeEntityId, activeConversationIdRef.current);
    }
  }, [chatOpen, activeEntityId, sending, fetchThreads]);

  // Stay synced across routes/panels when updated elsewhere
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{ entityId?: string; conversationId?: string }>
      ).detail;
      if (!activeEntityId || detail?.entityId !== activeEntityId || sending) return;
      void fetchThreads(
        activeEntityId,
        detail.conversationId ?? activeConversationIdRef.current,
      );
    };
    window.addEventListener(CONVERSATION_UPDATED_EVENT, handler);
    return () => window.removeEventListener(CONVERSATION_UPDATED_EVENT, handler);
  }, [activeEntityId, sending, fetchThreads]);

  // Auto-scroll to bottom on new message or stream delta
  const scrollSignal =
    messages.length + streamingTools.length + streamingApprovals.length + streamingText.length;
  useEffect(() => {
    if (!chatOpen || scrollSignal < 0) return;
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chatOpen, scrollSignal]);

  // Escape closes drawer cleanly
  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeChat();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [chatOpen, closeChat]);

  const handleNewThread = async () => {
    if (!activeEntityId || sending) return;
    setErrorMsg(null);
    setPendingFiles([]);
    setStreamingAssistantId(null);
    setStreamingText("");
    setStreamingPlan([]);
    setStreamingTools([]);
    setStreamingApprovals([]);
    try {
      const res = await fetch(`/api/entities/${activeEntityId}/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat Percakapan Agen baru");
      }
      const created = data.conversation as AgentConversationSummary;
      setThreads((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      setActiveConversationId(created.id);
      setMessages([]);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          getActiveThreadStorageKey(activeEntityId),
          created.id,
        );
      }
      notifyConversationUpdated(activeEntityId, created.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat Percakapan Agen baru",
      );
    }
  };

  const ensureConversationId = async (): Promise<string> => {
    if (activeConversationId) return activeConversationId;
    const res = await fetch(`/api/entities/${activeEntityId}/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Gagal memulai Percakapan Agen");
    }
    const created = data.conversation as AgentConversationSummary;
    setThreads((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
    setActiveConversationId(created.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        getActiveThreadStorageKey(activeEntityId),
        created.id,
      );
    }
    return created.id;
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added = Array.from(fileList);
    setPendingFiles((prev) => [...prev, ...added].slice(0, 5));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    if (!activeEntityId || sending) return;
    const text = (overrideText ?? inputText).trim();
    const filesToSend = [...pendingFiles];
    if (!text && filesToSend.length === 0) return;

    setSending(true);
    setErrorMsg(null);
    setInputText("");
    setPendingFiles([]);
    setStreamingText("");
    setStreamingPlan([]);
    setStreamingTools([]);
    setStreamingApprovals([]);
    setActivityState(filesToSend.length > 0 ? "understanding" : "processing");

    let conversationId = activeConversationId;
    try {
      conversationId = await ensureConversationId();

      let res: Response;
      if (filesToSend.length > 0) {
        const formData = new FormData();
        formData.append("content", text);
        formData.append("currentRoute", pathname || "/dashboard");
        if (activePeriod?.id) {
          formData.append("activePeriodId", activePeriod.id);
        }
        formData.append("stream", "true");
        for (const file of filesToSend) {
          formData.append("files", file);
        }
        res = await fetch(
          `/api/entities/${activeEntityId}/conversations/${conversationId}/messages`,
          {
            method: "POST",
            body: formData,
          },
        );
      } else {
        res = await fetch(
          `/api/entities/${activeEntityId}/conversations/${conversationId}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: text,
              currentRoute: pathname || "/dashboard",
              activePeriodId: activePeriod?.id ?? null,
              stream: true,
            }),
          },
        );
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Gagal mengirim pesan ke Agen Pembukuan");
      }
      if (!res.body) {
        throw new Error("Stream Percakapan Agen tidak tersedia");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamCompleted = false;

      const processLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return;
        const event = JSON.parse(trimmed) as AgentChatStreamEvent;

        if (event.type === "message_started") {
          setStreamingAssistantId(event.assistantMessageId);
          setStreamingMode(event.adapterMode);
          setStreamingModelId(event.modelId ?? null);
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== event.userMessage.id),
            event.userMessage,
          ]);
        } else if (event.type === "fallback_activated") {
          setStreamingMode("STUB");
          setStreamingModelId(null);
        } else if (event.type === "plan") {
          setStreamingPlan(event.steps);
        } else if (event.type === "tool_call_start") {
          setActivityState(mapToolToArvaState(event.toolName, event.toolCategory));
          setStreamingTools((prev) => [
            ...prev,
            {
              stepIndex: event.stepIndex,
              toolName: event.toolName,
              toolCategory: event.toolCategory,
              status: "SUCCESS",
              outcomeSummary: "Menjalankan tool...",
              durationMs: 0,
              args: event.args,
              isRunning: true,
            },
          ]);
        } else if (event.type === "tool_call_result") {
          const tc = event.toolCall;
          setStreamingTools((prev) => {
            const exists = prev.some((item) => item.stepIndex === tc.stepIndex);
            const updated: LiveChatToolItem = {
              stepIndex: tc.stepIndex,
              toolName: tc.toolName,
              toolCategory: tc.toolCategory,
              status: tc.status,
              outcomeSummary: tc.outcomeSummary,
              durationMs: tc.durationMs,
              args: tc.args,
              isRunning: false,
            };
            return exists
              ? prev.map((item) => (item.stepIndex === tc.stepIndex ? updated : item))
              : [...prev, updated];
          });
        } else if (event.type === "text_delta") {
          setStreamingText((prev) => prev + event.delta);
        } else if (event.type === "approval_pause") {
          setStreamingApprovals(event.approvals);
          setActivityState("validating");
        } else if (event.type === "message_completed") {
          streamCompleted = true;
          setStreamingAssistantId(null);
          setStreamingText("");
          setStreamingPlan([]);
          setStreamingTools([]);
          setStreamingApprovals([]);
          setMessages((prev) => [
            ...prev.filter(
              (m) =>
                m.id !== event.userMessage.id && m.id !== event.assistantMessage.id,
            ),
            event.userMessage,
            event.assistantMessage,
          ]);
          setThreads((prev) => [
            event.conversation,
            ...prev.filter((t) => t.id !== event.conversation.id),
          ]);
          if (event.assistantMessage.approvals.length > 0) {
            setActivityState(null);
          } else if (event.run.status === "FAILED") {
            triggerReaction("alert", { durationMs: 3500 });
          } else {
            triggerReaction("success", { durationMs: 3500 });
          }
          notifyConversationUpdated(activeEntityId, event.conversation.id);
        } else if (event.type === "error") {
          setErrorMsg(event.error);
          triggerReaction("alert", { durationMs: 3500 });
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const rawLine of lines) {
          processLine(rawLine);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const rawLine of buffer.split("\n")) {
          processLine(rawLine);
        }
      }

      if (!streamCompleted && conversationId) {
        await loadConversationDetail(activeEntityId, conversationId);
      }
      await refreshContext();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal mengirim pesan Percakapan Agen",
      );
      triggerReaction("alert", { durationMs: 3500 });
    } finally {
      setActivityState(null);
      setStreamingAssistantId(null);
      setSending(false);
    }
  };

  const handleApprovalDecided = async (
    _updated: ApprovalRequest,
    action: "APPROVE" | "REJECT",
  ) => {
    triggerReaction(action === "APPROVE" ? "thanks" : "understanding", {
      durationMs: 3800,
    });
    if (activeEntityId && activeConversationId) {
      await Promise.all([
        loadConversationDetail(activeEntityId, activeConversationId),
        refreshContext(),
      ]);
      notifyConversationUpdated(activeEntityId, activeConversationId);
    } else {
      await refreshContext();
    }
  };

  const streamingPreviewMessage: AgentConversationMessage | null =
    streamingAssistantId
      ? {
          id: streamingAssistantId,
          conversationId: activeConversationId ?? "",
          entityId: activeEntityId,
          role: "ASSISTANT",
          content: streamingText,
          agentRunId: null,
          attachmentDocumentIds: [],
          attachments: [],
          toolCallsSummary: [],
          approvalRequestIds: streamingApprovals.map((a) => a.id),
          approvals: streamingApprovals,
          contextMetadata: {
            adapterMode: streamingMode,
            modelId: streamingModelId,
          },
          createdAt: new Date().toISOString(),
        }
      : null;

  return (
    <AnimatePresence>
      {chatOpen && (
        <>
          <motion.div
            key="chat-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeChat}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-[#1F1F1F]/35 backdrop-blur-[1px]"
          />

          <motion.aside
            key="chat-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Percakapan Agen"
            data-testid="agent-chat-drawer"
            initial={{ x: "100%", opacity: 0.9 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0.9 }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="m3-dialog-shadow fixed inset-0 z-50 flex h-[100dvh] w-full flex-col bg-[#F8F9FA] lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[min(460px,100vw)] lg:border-l lg:border-[#DADCE0]"
          >
            {/* Header */}
            <header className="flex shrink-0 flex-col gap-2 border-b border-[#DADCE0] bg-[#FFFFFF] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] p-0.5">
                    <ArvaAvatar state={arvaState} className="h-9 w-9" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold leading-5 text-[#1F1F1F]">
                      Percakapan Agen
                    </h2>
                    <p
                      data-testid="chat-arva-state-label"
                      className="truncate text-[11px] font-medium text-[#0B57D0]"
                    >
                      Arva &bull; {stateLabel}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid="chat-new-thread-button"
                    onClick={() => void handleNewThread()}
                    disabled={sending || !activeEntityId}
                    aria-label="Mulai Percakapan Baru"
                    title="Percakapan Baru"
                    className="inline-flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 text-[12px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] disabled:opacity-50 lg:h-10 lg:min-w-0"
                  >
                    <MessageSquarePlus className="h-4 w-4 text-[#0B57D0]" aria-hidden="true" />
                    <span className="hidden sm:inline">Baru</span>
                  </button>
                  <button
                    type="button"
                    data-testid="chat-drawer-close"
                    onClick={closeChat}
                    aria-label="Tutup Percakapan Agen"
                    className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#F1F3F4] lg:h-10 lg:w-10"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Active Context Pill + Thread Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  data-testid="chat-context-pill"
                  className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-medium text-[#0B57D0]"
                >
                  <span className="truncate">
                    {context?.entity.name ?? "Entitas"}
                  </span>
                  <span aria-hidden="true">&bull;</span>
                  <span className="shrink-0">
                    {activePeriod?.label ?? "Periode"}
                  </span>
                  <span aria-hidden="true">&bull;</span>
                  <span className="shrink-0">{resolveRouteLabel(pathname)}</span>
                </span>

                {threads.length > 0 && (
                  <div className="w-full">
                    <label htmlFor="chat-thread-select" className="sr-only">
                      Pilih riwayat Percakapan Agen
                    </label>
                    <select
                      id="chat-thread-select"
                      data-testid="chat-thread-select"
                      value={activeConversationId ?? ""}
                      disabled={sending}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        if (nextId && activeEntityId) {
                          void loadConversationDetail(activeEntityId, nextId);
                        }
                      }}
                      className="min-h-[40px] w-full rounded-lg border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-[12px] font-medium text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none"
                    >
                      {threads.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.messageCount} pesan)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </header>

            {/* Dismissible Contextual Arva Coaching Strip */}
            <AnimatePresence>
              {coachingOpen && coaching && (
                <motion.aside
                  role="status"
                  aria-live="polite"
                  data-testid="arva-coaching-bubble"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="shrink-0 overflow-hidden border-b border-[#D3E3FD] bg-[#E8F0FE]/85"
                >
                  <div className="flex items-start justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-[#0B57D0]">
                        {coaching.title}
                      </p>
                      <p className="mt-0.5 text-[12px] leading-4 text-[#1F1F1F]">
                        {coaching.message}
                      </p>
                      {coaching.action && (
                        <Link
                          href={coaching.action.href}
                          onClick={dismissCoaching}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] hover:underline"
                        >
                          <span>{coaching.action.label}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="arva-coaching-dismiss"
                      onClick={dismissCoaching}
                      aria-label="Tutup pesan Arva"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#D3E3FD]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {/* Scrollable Messages */}
            <div
              data-testid="chat-messages-list"
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
            >
              {loadingThread && messages.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-[13px] text-[#5F6368]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Memuat riwayat percakapan...
                </div>
              ) : messages.length === 0 && !streamingPreviewMessage ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-4">
                  <p className="text-[13px] font-semibold text-[#1F1F1F]">
                    Tanya Arva atau lampirkan Dokumen Sumber
                  </p>
                  <p className="text-[12px] leading-[18px] text-[#444746]">
                    Anda dapat menanyakan laba rugi, saldo kas, pajak UMKM/PKP,
                    rekonsiliasi bank, atau langsung melampirkan nota/faktur/CSV
                    mutasi. Perubahan Buku Besar selalu berhenti di{" "}
                    <strong className="font-semibold text-[#1F1F1F]">
                      Gerbang Persetujuan
                    </strong>
                    .
                  </p>
                  <div className="flex flex-col gap-2">
                    {CHAT_STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        data-testid="chat-starter-chip"
                        onClick={() => void handleSendMessage(prompt)}
                        className="min-h-[48px] rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 text-left text-[12px] font-medium leading-4 text-[#1F1F1F] transition-colors hover:border-[#8AB4F8] hover:bg-[#E8F0FE]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((message) => (
                    <ChatMessageItem
                      key={message.id}
                      entityId={activeEntityId}
                      message={message}
                      onApprovalDecided={handleApprovalDecided}
                    />
                  ))}

                  {streamingPreviewMessage && (
                    <div className="flex flex-col gap-2">
                      {streamingPlan.length > 0 && (
                        <div className="rounded-xl border border-[#DADCE0] bg-[#FFFFFF] px-3 py-2">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5F6368]">
                            Rencana Kerja
                          </p>
                          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] leading-4 text-[#444746]">
                            {streamingPlan.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                      <ChatMessageItem
                        entityId={activeEntityId}
                        message={streamingPreviewMessage}
                        liveTools={streamingTools}
                        liveApprovals={streamingApprovals}
                        isStreaming
                        onApprovalDecided={handleApprovalDecided}
                      />
                    </div>
                  )}
                </>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  data-testid="chat-error-banner"
                  className="flex items-start gap-2 rounded-xl border border-[#EA4335]/40 bg-[#FCE8E6] px-3 py-2 text-[12px] text-[#B3261E]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
              className="shrink-0 border-t border-[#DADCE0] bg-[#FFFFFF] px-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))]"
            >
              <ComposerFileChips
                files={pendingFiles}
                onRemove={(idx) =>
                  setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                }
              />

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  data-testid="chat-file-input"
                  type="file"
                  multiple
                  accept="image/*,.pdf,.csv,.xlsx,.txt"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                  className="sr-only"
                />
                <button
                  type="button"
                  data-testid="chat-attach-button"
                  disabled={sending || pendingFiles.length >= 5}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Lampirkan Dokumen Sumber"
                  title="Lampirkan nota, faktur PDF, atau mutasi CSV/XLSX"
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#DADCE0] bg-[#F8F9FA] text-[#444746] transition-colors hover:bg-[#E8F0FE] hover:text-[#0B57D0] disabled:opacity-50"
                >
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1 rounded-2xl border border-[#747775] bg-[#FFFFFF] px-3 py-2 focus-within:border-[#1A73E8] focus-within:ring-2 focus-within:ring-[#1A73E8]/25">
                  <label htmlFor="chat-composer-input" className="sr-only">
                    Tulis pesan untuk Agen Pembukuan
                  </label>
                  <textarea
                    id="chat-composer-input"
                    data-testid="chat-composer-input"
                    rows={1}
                    value={inputText}
                    disabled={sending}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage();
                      }
                    }}
                    placeholder="Tanya pembukuan, pajak, atau lampirkan bukti..."
                    className="max-h-28 w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-5 text-[#1F1F1F] placeholder:text-[#5F6368] focus:outline-none focus:ring-0 disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  data-testid="chat-send-button"
                  disabled={sending || (!inputText.trim() && pendingFiles.length === 0)}
                  aria-label="Kirim pesan"
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-[#FFFFFF] transition-colors hover:bg-[#1557B0] disabled:bg-[#F1F3F4] disabled:text-[#5F6368]"
                >
                  {sending ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
