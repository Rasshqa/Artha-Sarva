import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { LedgerError } from "@/services/ledger";

export function handleApiError(error: unknown, fallbackMessage: string) {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0]?.message;
    return NextResponse.json(
      {
        error: firstIssue || "Data yang dikirim tidak valid",
        details: error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }
  if (error instanceof LedgerError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode },
    );
  }
  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
