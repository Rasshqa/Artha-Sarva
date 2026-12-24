import type { ArvaState } from "@/components/arva";
import type { AgentToolCategory, SourceDocumentType } from "@/types/domain";

export const CONVERSATION_UPDATED_EVENT = "artha-sarva:conversation-updated";

export const CHAT_STARTER_PROMPTS = [
  "Berapa laba bersih dan saldo kas saat ini?",
  "Hitung Ringkasan Pajak PP 55/2022 & sitasi regulasi.",
  "Cek Rekonsiliasi Bank dan Anomali yang terbuka.",
  "Ajukan Tutup Buku periode aktif ke Gerbang Persetujuan.",
];

export const ROUTE_CONTEXT_LABELS: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/dokumen-agen": "Dokumen & Agen",
  "/gerbang-persetujuan": "Gerbang Persetujuan",
  "/jurnal-buku-besar": "Jurnal & Buku Besar",
  "/rekonsiliasi-anomali": "Rekonsiliasi & Anomali",
  "/laporan-pajak": "Laporan & Pajak",
};

export const DOC_TYPE_SHORT_LABELS: Record<SourceDocumentType, string> = {
  RECEIPT: "Nota",
  INVOICE: "Faktur",
  TRANSFER_PROOF: "Bukti Transfer",
  BANK_STATEMENT: "Mutasi Bank",
  OTHER: "Dokumen",
};

export function resolveRouteLabel(pathname: string | null | undefined): string {
  if (!pathname) return "Workspace";
  for (const [prefix, label] of Object.entries(ROUTE_CONTEXT_LABELS)) {
    if (pathname.startsWith(prefix)) return label;
  }
  return pathname;
}

export function mapToolToArvaState(
  toolName: string,
  toolCategory: AgentToolCategory,
): ArvaState {
  if (toolCategory === "HITL_GATED") return "validating";
  if (
    toolName.includes("report") ||
    toolName.includes("statement") ||
    toolName.includes("tax")
  ) {
    return "report_processing";
  }
  if (
    toolName.includes("anomal") ||
    toolName.includes("reconcile") ||
    toolName.includes("duplicate")
  ) {
    return "analyzing";
  }
  if (toolName.includes("extract") || toolName.includes("parse")) {
    return "understanding";
  }
  return "processing";
}

export function notifyConversationUpdated(entityId: string, conversationId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CONVERSATION_UPDATED_EVENT, {
      detail: { entityId, conversationId },
    }),
  );
}
