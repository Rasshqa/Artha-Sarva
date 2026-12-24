const PREVIEWABLE_CONTENT_TYPES = new Map<string, string>([
  ["image/jpeg", "image/jpeg"],
  ["image/png", "image/png"],
  ["image/webp", "image/webp"],
  ["image/gif", "image/gif"],
  ["application/pdf", "application/pdf"],
  ["text/plain", "text/plain; charset=utf-8"],
  ["text/csv", "text/csv; charset=utf-8"],
]);

export type PreviewKind = "image" | "pdf" | "text" | "unsupported";

export function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function resolvePreviewableContentType(mimeType: string): string | null {
  return PREVIEWABLE_CONTENT_TYPES.get(normalizeMimeType(mimeType)) ?? null;
}

export function isPreviewableMimeType(mimeType: string): boolean {
  return resolvePreviewableContentType(mimeType) !== null;
}

export function getPreviewKind(mimeType: string): PreviewKind {
  const normalized = normalizeMimeType(mimeType);
  if (!PREVIEWABLE_CONTENT_TYPES.has(normalized)) return "unsupported";
  if (normalized.startsWith("image/")) return "image";
  if (normalized === "application/pdf") return "pdf";
  return "text";
}

export function sanitizeInlineFilename(fileName: string): string {
  const base = fileName.replace(/[/\\]/g, "_").replace(/[\r\n"<>|:*?]+/g, "_");
  const ascii = base.replace(/[^\x20-\x7E]/g, "_").trim();
  return ascii.slice(0, 120) || "dokumen";
}
