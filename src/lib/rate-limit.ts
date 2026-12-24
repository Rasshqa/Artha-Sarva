import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { logRateLimitHit } from "@/lib/logger";

export type RateLimitBucket =
  | "agent_run"
  | "chat_message"
  | "upload"
  | "auth"
  | "demo_reset";

export interface RateLimitRule {
  windowMs: number;
  ipLimit: number;
  sessionLimit?: number;
}

const DEFAULT_RULES: Record<RateLimitBucket, RateLimitRule> = {
  agent_run: { windowMs: 60_000, sessionLimit: 25, ipLimit: 50 },
  chat_message: { windowMs: 60_000, sessionLimit: 40, ipLimit: 80 },
  upload: { windowMs: 60_000, sessionLimit: 40, ipLimit: 80 },
  auth: { windowMs: 60_000, ipLimit: 20 },
  demo_reset: { windowMs: 60_000, sessionLimit: 15, ipLimit: 30 },
};

const MAX_STORE_KEYS = 2_000;
const store = new Map<string, number[]>();
let testOverrides: Partial<Record<RateLimitBucket, RateLimitRule>> | null = null;

function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex").slice(0, 12);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function pruneOldEntries(now: number, maxWindowMs: number): void {
  if (store.size < MAX_STORE_KEYS) return;
  for (const [key, timestamps] of store.entries()) {
    const fresh = timestamps.filter((t) => now - t < maxWindowMs);
    if (fresh.length === 0) {
      store.delete(key);
    } else if (fresh.length !== timestamps.length) {
      store.set(key, fresh);
    }
  }
}

export function resetRateLimiter(): void {
  store.clear();
}

export function setRateLimitOverridesForTests(
  overrides: Partial<Record<RateLimitBucket, RateLimitRule>> | null,
): void {
  testOverrides = overrides;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
}

export function enforceRateLimit(
  request: Request,
  bucket: RateLimitBucket,
  ownerScope?: string | null,
): NextResponse | null {
  const rule = testOverrides?.[bucket] ?? DEFAULT_RULES[bucket];
  const now = Date.now();
  const cutoff = now - rule.windowMs;
  pruneOldEntries(now, rule.windowMs);

  const ip = getClientIp(request);
  const candidates: Array<{
    scopeType: "session" | "ip";
    storeKey: string;
    limit: number;
  }> = [];

  if (ownerScope && rule.sessionLimit !== undefined) {
    candidates.push({
      scopeType: "session",
      storeKey: `${bucket}:s:${ownerScope}`,
      limit: rule.sessionLimit,
    });
  }
  candidates.push({
    scopeType: "ip",
    storeKey: `${bucket}:ip:${ip}`,
    limit: rule.ipLimit,
  });

  // Two-phase check: prune & verify all scopes before mutating timestamps.
  const pruned = candidates.map((c) => {
    const existing = store.get(c.storeKey) ?? [];
    const active = existing.filter((t) => t > cutoff);
    if (active.length === 0) {
      store.delete(c.storeKey);
    } else {
      store.set(c.storeKey, active);
    }
    return { ...c, active };
  });

  for (const item of pruned) {
    if (item.active.length >= item.limit) {
      const oldest = item.active[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldest + rule.windowMs - now) / 1000),
      );
      logRateLimitHit({
        bucket,
        keyHash: hashKey(item.storeKey),
        limit: item.limit,
        windowMs: rule.windowMs,
        retryAfterSec,
        scopeType: item.scopeType,
      });
      return NextResponse.json(
        {
          error: `Permintaan terlalu sering dalam waktu singkat. Mohon tunggu ${retryAfterSec} detik lalu coba lagi.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSec),
            "X-RateLimit-Limit": String(item.limit),
            "X-RateLimit-Remaining": "0",
            "Cache-Control": "no-store",
          },
        },
      );
    }
  }

  for (const item of pruned) {
    item.active.push(now);
    store.set(item.storeKey, item.active);
  }

  return null;
}
