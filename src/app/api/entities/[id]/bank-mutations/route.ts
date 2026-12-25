import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertValidUploadSignature } from "@/lib/upload-validation";
import { listBankMutations, parseBankStatement } from "@/services/reconciliation";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const mutations = await listBankMutations(id);
    return NextResponse.json({ mutations });
  } catch (error) {
    return handleApiError(error, "Gagal memuat Mutasi Bank");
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
    let mimeType = "text/csv";
    let buffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "File Mutasi Bank (CSV/XLSX) wajib dilampirkan" },
          { status: 400 },
        );
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file Mutasi Bank melebihi batas maksimal 10 MB" },
          { status: 413 },
        );
      }
      fileName = file.name;
      mimeType = file.type || "text/csv";
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = (await request.json()) as {
        fileName?: string;
        mimeType?: string;
        contentBase64?: string;
        textContent?: string;
      };
      fileName = body.fileName ?? "mutasi-bank.csv";
      mimeType = body.mimeType ?? "text/csv";
      buffer = body.contentBase64
        ? Buffer.from(body.contentBase64, "base64")
        : Buffer.from(body.textContent ?? "", "utf8");
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Ukuran file Mutasi Bank melebihi batas maksimal 10 MB" },
          { status: 413 },
        );
      }
    }

    assertValidUploadSignature({ fileName, mimeType, buffer });

    const result = await parseBankStatement(id, {
      fileName,
      mimeType,
      buffer,
      createdBy: session.actorLabel,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal mem-parsing file Mutasi Bank");
  }
}
