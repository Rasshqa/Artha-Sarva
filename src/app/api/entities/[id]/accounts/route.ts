import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  createChartOfAccount,
  listChartOfAccounts,
} from "@/services/entities";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const accounts = await listChartOfAccounts(id);
    return NextResponse.json({ accounts });
  } catch (error) {
    return handleApiError(error, "Gagal memuat Daftar Akun");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const session = await requireEntityAccess(request, id);
    const body = await request.json();
    const account = await createChartOfAccount(id, body, session.actorLabel);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal menambahkan akun baru ke Daftar Akun");
  }
}
