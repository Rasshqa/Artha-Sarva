import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  assertValidUploadSignature,
  parseDocumentType,
} from "@/lib/upload-validation";
import {
  listSourceDocuments,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import type { SourceDocumentType } from "@/types/domain";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const documents = await listSourceDocuments(id);
    return NextResponse.json({ documents });
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Dokumen Sumber");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const rateLimited = enforceRateLimit(request, "upload", session.ownerScope);
    if (rateLimited) return rateLimited;
    const contentType = request.headers.get("content-type") ?? "";

    let fileName = "";
    let mimeType = "application/octet-stream";
    let buffer: Buffer;
    let documentType: SourceDocumentType | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "File Dokumen Sumber wajib dilampirkan" },
          { status: 400 },
        );
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file melebihi batas maksimal 10 MB" },
          { status: 413 },
        );
      }
      fileName = file.name;
      mimeType = file.type || "application/octet-stream";
      buffer = Buffer.from(await file.arrayBuffer());
      documentType = parseDocumentType(formData.get("documentType"));
    } else {
      const body = (await request.json()) as {
        fileName?: string;
        mimeType?: string;
        contentBase64?: string;
        textContent?: string;
        documentType?: unknown;
      };
      fileName = body.fileName ?? "";
      mimeType = body.mimeType ?? "application/octet-stream";
      buffer = body.contentBase64
        ? Buffer.from(body.contentBase64, "base64")
        : Buffer.from(body.textContent ?? "", "utf8");
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file melebihi batas maksimal 10 MB" },
          { status: 413 },
        );
      }
      documentType = parseDocumentType(body.documentType);
    }

    assertValidUploadSignature({ fileName, mimeType, buffer });

    const document = await uploadAndExtractSourceDocument(id, {
      fileName,
      mimeType,
      buffer,
      documentType,
      createdBy: session.actorLabel,
    });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal mengunggah & mengekstrak Dokumen Sumber");
  }
}
