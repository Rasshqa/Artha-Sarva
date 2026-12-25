import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  resolvePreviewableContentType,
  sanitizeInlineFilename,
} from "@/lib/document-preview";
import { readSourceDocumentFile } from "@/lib/storage";
import { getSourceDocument } from "@/services/documents";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; documentId: string }> },
) {
  try {
    const { id, documentId } = await context.params;
    await requireEntityAccess(request, id);
    const doc = await getSourceDocument(id, documentId);
    if (!doc) {
      return NextResponse.json(
        { error: "Dokumen Sumber tidak ditemukan" },
        {
          status: 404,
          headers: { "X-Content-Type-Options": "nosniff" },
        },
      );
    }

    const safeContentType = resolvePreviewableContentType(doc.mimeType);
    if (!safeContentType) {
      return NextResponse.json(
        {
          error: `Tipe file "${doc.mimeType}" tidak didukung untuk pratinjau langsung`,
        },
        {
          status: 415,
          headers: {
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
          },
        },
      );
    }

    let buffer: Buffer;
    try {
      buffer = await readSourceDocumentFile(doc.storagePath, doc.storageBackend);
    } catch {
      return NextResponse.json(
        { error: "File fisik Dokumen Sumber tidak ditemukan" },
        {
          status: 404,
          headers: { "X-Content-Type-Options": "nosniff" },
        },
      );
    }

    const safeFileName = sanitizeInlineFilename(doc.fileName);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": safeContentType,
        "Content-Disposition": `inline; filename="${safeFileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error, "Gagal memuat pratinjau Dokumen Sumber");
  }
}
