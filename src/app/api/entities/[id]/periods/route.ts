import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  createAccountingPeriod,
  listAccountingPeriods,
} from "@/services/entities";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const periods = await listAccountingPeriods(id);
    return NextResponse.json({ periods });
  } catch (error) {
    return handleApiError(error, "Gagal memuat daftar Periode Akuntansi");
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
    const period = await createAccountingPeriod(id, body, session.actorLabel);
    return NextResponse.json({ period }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "Gagal membuat Periode Akuntansi baru");
  }
}
