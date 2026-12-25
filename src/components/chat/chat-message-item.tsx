"use client";

import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { formatDateTimeId } from "@/lib/format";
import type {
  AgentConversationMessage,
  ApprovalRequest,
} from "@/types/domain";
import { ChatApprovalCard } from "./chat-approval-card";
import { ChatAttachmentPreviewList } from "./chat-attachment-preview";
import { ChatToolChips, type LiveChatToolItem } from "./chat-tool-chips";

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1F1F1F]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="font-metric rounded bg-[#F1F3F4] px-1 py-0.5 text-[11px] font-medium text-[#1F1F1F]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keySuffix: string) => {
    if (listItems.length === 0) return;
    const items = listItems;
    listItems = [];
    blocks.push(
      <ul key={`list-${keySuffix}`} className="my-1 list-disc space-y-0.5 pl-4">
        {items.map((item, idx) => (
          <li key={idx} className="text-[13px] leading-[19px]">
            {renderInlineMarkdown(item)}
          </li>
        ))}
      </ul>,
    );
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      flushList(String(i));
      continue;
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      listItems.push(trimmed.slice(2));
      continue;
    }
    flushList(String(i));
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4
          key={`h4-${i}`}
          className="mt-2 mb-0.5 text-[13px] font-semibold leading-5 text-[#0B57D0] first:mt-0"
        >
          {renderInlineMarkdown(trimmed.slice(4))}
        </h4>,
      );
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="mt-2 mb-0.5 text-[14px] font-semibold leading-5 text-[#1F1F1F] first:mt-0"
        >
          {renderInlineMarkdown(trimmed.slice(3))}
        </h3>,
      );
      continue;
    }
    blocks.push(
      <p key={`p-${i}`} className="text-[13px] leading-[19px] break-words">
        {renderInlineMarkdown(trimmed)}
      </p>,
    );
  }
  flushList("end");

  return <div className="flex flex-col gap-1">{blocks}</div>;
}

export function ChatMessageItem({
  entityId,
  message,
  liveTools,
  liveApprovals,
  isStreaming = false,
  onApprovalDecided,
}: {
  entityId: string;
  message: AgentConversationMessage;
  liveTools?: LiveChatToolItem[];
  liveApprovals?: ApprovalRequest[];
  isStreaming?: boolean;
  onApprovalDecided: (
    updated: ApprovalRequest,
    action: "APPROVE" | "REJECT",
  ) => Promise<void> | void;
}) {
  if (message.role === "SYSTEM") {
    return (
      <div
        data-testid="chat-message-system"
        className="flex items-start gap-2 rounded-xl border border-[#1A73E8]/25 bg-[#E8F0FE]/70 px-3 py-2 text-[12px] leading-4 text-[#041E49]"
      >
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0B57D0]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <SafeMarkdown content={message.content} />
          <p className="mt-1 text-[10px] text-[#5F6368]">
            {formatDateTimeId(message.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  if (message.role === "USER") {
    return (
      <div
        data-testid="chat-message-user"
        className="flex justify-end"
      >
        <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[#1A73E8] px-3.5 py-2.5 text-[#FFFFFF]">
          <ChatAttachmentPreviewList
            attachments={message.attachments}
            onUserBubble
          />
          <p className="whitespace-pre-wrap break-words text-[13px] leading-[19px]">
            {message.content}
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5 text-[10px] text-[#FFFFFF]/80">
            {message.contextMetadata.activePeriodLabel && (
              <span>{message.contextMetadata.activePeriodLabel}</span>
            )}
            <span>&bull; {formatDateTimeId(message.createdAt)}</span>
          </div>
        </div>
      </div>
    );
  }

  const tools = liveTools ?? message.toolCallsSummary;
  const approvals = liveApprovals ?? message.approvals;

  return (
    <div
      data-testid="chat-message-assistant"
      className="flex justify-start"
    >
      <div className="w-full max-w-[96%] rounded-2xl rounded-bl-sm border border-[#DADCE0] bg-[#FFFFFF] px-3.5 py-2.5 text-[#1F1F1F]">
        {message.contextMetadata.fallbackUsed && (
          <p className="mb-1.5 rounded-lg border border-[#F9AB00]/50 bg-[#FEF7E0] px-2 py-1 text-[11px] leading-4 text-[#8A4F00]">
            Mode inferensi beralih aman ke Fallback Deterministik.
          </p>
        )}

        {message.content ? (
          <SafeMarkdown content={message.content} />
        ) : isStreaming ? (
          <p className="text-[13px] text-[#5F6368]">Menyusun jawaban...</p>
        ) : null}

        <ChatToolChips tools={tools} />

        {approvals.map((approval) => (
          <ChatApprovalCard
            key={approval.id}
            entityId={entityId}
            approval={approval}
            onDecided={onApprovalDecided}
          />
        ))}

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#5F6368]">
          <span>
            Agen Pembukuan
            {message.contextMetadata.adapterMode === "LIVE"
              ? ` • ${message.contextMetadata.modelId || "Gemini Live"}`
              : message.contextMetadata.fallbackUsed
                ? " • Fallback Deterministik"
                : " • Stub Deterministik"}
          </span>
          {!isStreaming && <span>{formatDateTimeId(message.createdAt)}</span>}
        </div>
      </div>
    </div>
  );
}
