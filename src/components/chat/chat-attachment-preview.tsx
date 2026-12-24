"use client";

import { FileSpreadsheet, FileText, ImageIcon, X } from "lucide-react";
import { formatIdr } from "@/lib/format";
import type { AgentChatAttachment } from "@/types/domain";
import { DOC_TYPE_SHORT_LABELS } from "./types";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(mimeType: string, fileName: string) {
  const lower = fileName.toLowerCase();
  if (mimeType.startsWith("image/")) {
    return ImageIcon;
  }
  if (
    lower.endsWith(".csv") ||
    lower.endsWith(".xlsx") ||
    mimeType.includes("csv") ||
    mimeType.includes("spreadsheet")
  ) {
    return FileSpreadsheet;
  }
  return FileText;
}

export function ChatAttachmentPreviewList({
  attachments,
  onUserBubble = false,
}: {
  attachments: AgentChatAttachment[];
  onUserBubble?: boolean;
}) {
  if (attachments.length === 0) return null;

  return (
    <ul className="mb-2 flex flex-col gap-1.5" data-testid="chat-attachment-list">
      {attachments.map((att) => {
        const Icon = getFileIcon(att.mimeType, att.fileName);
        return (
          <li
            key={att.id}
            data-testid="chat-attachment-preview"
            className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[12px] leading-4 ${
              onUserBubble
                ? "border-[#FFFFFF]/30 bg-[#FFFFFF]/15 text-[#FFFFFF]"
                : "border-[#DADCE0] bg-[#F8F9FA] text-[#1F1F1F]"
            }`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{att.fileName}</p>
              <p
                className={`mt-0.5 text-[11px] ${
                  onUserBubble ? "text-[#FFFFFF]/85" : "text-[#5F6368]"
                }`}
              >
                {DOC_TYPE_SHORT_LABELS[att.documentType]} &bull;{" "}
                {formatFileSize(att.fileSizeBytes)}
                {att.confidenceScore !== null &&
                  ` • Keyakinan ${Math.round(att.confidenceScore * 100)}%`}
              </p>
              {att.extractedVendor && (
                <p
                  className={`mt-0.5 truncate text-[11px] ${
                    onUserBubble ? "text-[#FFFFFF]/90" : "text-[#444746]"
                  }`}
                >
                  {att.extractedVendor}
                  {att.extractedTotalAmount !== null
                    ? ` • ${formatIdr(att.extractedTotalAmount)}`
                    : ""}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ComposerFileChips({
  files,
  onRemove,
}: {
  files: File[];
  onRemove: (index: number) => void;
}) {
  if (files.length === 0) return null;

  return (
    <ul className="mb-2 flex flex-wrap gap-1.5" data-testid="chat-composer-attachments">
      {files.map((file, idx) => {
        const Icon = getFileIcon(file.type, file.name);
        return (
          <li
            key={`${file.name}-${file.size}-${idx}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#8AB4F8] bg-[#E8F0FE] py-1 pr-1 pl-2.5 text-[12px] font-medium text-[#0B57D0]"
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="max-w-[180px] truncate">{file.name}</span>
            <span className="shrink-0 text-[11px] text-[#0B57D0]/75">
              {formatFileSize(file.size)}
            </span>
            <button
              type="button"
              onClick={() => onRemove(idx)}
              aria-label={`Hapus lampiran ${file.name}`}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#0B57D0] hover:bg-[#D3E3FD]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
