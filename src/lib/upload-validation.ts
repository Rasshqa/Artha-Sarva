import { normalizeMimeType } from "@/lib/document-preview";
import { LedgerError } from "@/services/ledger";
import type { SourceDocumentType } from "@/types/domain";

export const ALLOWED_DOCUMENT_TYPES = new Set<SourceDocumentType>([
  "RECEIPT",
  "INVOICE",
  "TRANSFER_PROOF",
  "BANK_STATEMENT",
  "OTHER",
]);

export function parseDocumentType(raw: unknown): SourceDocumentType | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw !== "string") {
    throw new LedgerError("Tipe Dokumen Sumber tidak valid", 400);
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!ALLOWED_DOCUMENT_TYPES.has(trimmed as SourceDocumentType)) {
    throw new LedgerError(`Tipe Dokumen Sumber tidak valid: ${trimmed}`, 400);
  }
  return trimmed as SourceDocumentType;
}

type SignatureKind = "png" | "jpeg" | "webp" | "gif" | "pdf" | "zip";

const MIME_TO_SIGNATURE = new Map<string, SignatureKind>([
  ["image/png", "png"],
  ["image/jpeg", "jpeg"],
  ["image/jpg", "jpeg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["application/pdf", "pdf"],
  ["application/zip", "zip"],
  ["application/x-zip-compressed", "zip"],
  [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "zip",
  ],
]);

const EXT_TO_SIGNATURE = new Map<string, SignatureKind>([
  [".png", "png"],
  [".jpg", "jpeg"],
  [".jpeg", "jpeg"],
  [".webp", "webp"],
  [".gif", "gif"],
  [".pdf", "pdf"],
  [".zip", "zip"],
  [".xlsx", "zip"],
]);

const SIGNATURE_LABELS: Record<SignatureKind, string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
  gif: "GIF",
  pdf: "PDF",
  zip: "ZIP/XLSX",
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const GIF87A_MAGIC = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]; // GIF87a
const GIF89A_MAGIC = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]; // GIF89a
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function startsWithBytes(buffer: Buffer, signature: number[]): boolean {
  if (buffer.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buffer[i] !== signature[i]) return false;
  }
  return true;
}

export function matchesSignature(buffer: Buffer, kind: SignatureKind): boolean {
  switch (kind) {
    case "png":
      return startsWithBytes(buffer, PNG_MAGIC);
    case "jpeg":
      return startsWithBytes(buffer, JPEG_MAGIC);
    case "webp":
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "gif":
      return (
        startsWithBytes(buffer, GIF87A_MAGIC) ||
        startsWithBytes(buffer, GIF89A_MAGIC)
      );
    case "pdf":
      return startsWithBytes(buffer, PDF_MAGIC);
    case "zip":
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
          (buffer[2] === 0x05 && buffer[3] === 0x06) ||
          (buffer[2] === 0x07 && buffer[3] === 0x08))
      );
  }
}

function getLowerExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx < 0) return "";
  return fileName.slice(idx).trim().toLowerCase();
}

export function assertValidUploadSignature(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): void {
  if (params.buffer.length === 0) {
    throw new LedgerError("File Dokumen Sumber tidak boleh kosong", 400);
  }

  const normalizedMime = normalizeMimeType(params.mimeType);
  const ext = getLowerExtension(params.fileName);

  const expectedByMime = MIME_TO_SIGNATURE.get(normalizedMime);
  const expectedByExt = EXT_TO_SIGNATURE.get(ext);

  if (expectedByMime && !matchesSignature(params.buffer, expectedByMime)) {
    throw new LedgerError(
      `Isi biner file tidak sesuai dengan format ${SIGNATURE_LABELS[expectedByMime]} yang dideklarasikan.`,
      400,
    );
  }

  if (expectedByExt && !matchesSignature(params.buffer, expectedByExt)) {
    throw new LedgerError(
      `Isi biner file tidak sesuai dengan ekstensi ${ext} (${SIGNATURE_LABELS[expectedByExt]}).`,
      400,
    );
  }
}
