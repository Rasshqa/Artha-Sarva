import { NextResponse } from "next/server";
import { query } from "@/db/pool";
import { getGeminiAdapter } from "@/lib/ai/gemini-adapter";
import { logApiError } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  const aiMode = getGeminiAdapter().isStub ? "STUB" : "LIVE";

  try {
    await query("SELECT 1");
    const latencyMs = Math.max(0, Date.now() - startedAt);

    let latestMigration: string | null = null;
    try {
      const migRes = await query<{ filename: string }>(
        "SELECT filename FROM schema_migrations ORDER BY filename DESC LIMIT 1",
      );
      latestMigration = migRes.rows[0]?.filename ?? null;
    } catch {
      latestMigration = null;
    }

    return NextResponse.json(
      {
        status: "ok",
        timestamp: new Date().toISOString(),
        database: {
          status: "up",
          latencyMs,
          latestMigration,
        },
        ai: {
          mode: aiMode,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    logApiError("health.database_unreachable", error, { latencyMs });

    return NextResponse.json(
      {
        status: "error",
        timestamp: new Date().toISOString(),
        database: {
          status: "down",
          latencyMs,
          latestMigration: null,
        },
        ai: {
          mode: aiMode,
        },
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
