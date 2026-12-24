import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/auth-adapter";
import { logApiError } from "@/lib/logger";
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
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode },
    );
  }
  if (error instanceof LedgerError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode },
    );
  }
  const pgCode =
    typeof error === "object" && error !== null && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;
  if (pgCode === "22P02") {
    return NextResponse.json(
      { error: "Format ID atau parameter tidak valid" },
      { status: 400 },
    );
  }
  logApiError("api.unhandled_error", error, { fallbackMessage });
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
