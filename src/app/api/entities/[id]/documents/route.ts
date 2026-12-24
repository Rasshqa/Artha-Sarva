import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import {
  listSourceDocuments,
  uploadAndExtractSourceDocument,
} from "@/services/documents";
import type { SourceDocumentType } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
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
      fileName = file.name;
      mimeType = file.type || "application/octet-stream";
      buffer = Buffer.from(await file.arrayBuffer());
      const rawType = formData.get("documentType");
      if (typeof rawType === "string" && rawType.trim()) {
        documentType = rawType.trim() as SourceDocumentType;
      }
    } else {
      const body = (await request.json()) as {
        fileName?: string;
        mimeType?: string;
        contentBase64?: string;
        textContent?: string;
        documentType?: SourceDocumentType;
      };
      fileName = body.fileName ?? "";
      mimeType = body.mimeType ?? "application/octet-stream";
      buffer = body.contentBase64
        ? Buffer.from(body.contentBase64, "base64")
        : Buffer.from(body.textContent ?? "", "utf8");
      documentType = body.documentType;
    }

    const document = await uploadAndExtractSourceDocument(id, {
      fileName,
      mimeType,
      buffer,
      documentType,
    });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal mengunggah & mengekstrak Dokumen Sumber");
  }
}
