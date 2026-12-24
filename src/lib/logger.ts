export type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_RE =
  /^(password|passwordhash|token|sessiontoken|accesstoken|refreshtoken|cookie|set-cookie|authorization|apikey|api_key|secret|servicerolekey|connectionstring|databaseurl|postgresurl|dsn)$/i;

const CONNECTION_URL_RE = /\bpostgres(?:ql)?:\/\/[^\s"'<>]+/gi;

function sanitizeString(value: string): string {
  return value.replace(CONNECTION_URL_RE, "[REDACTED_URL]");
}

function getErrorCode(error: Error): string | undefined {
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  return undefined;
}

export function redactSensitiveData(
  value: unknown,
  seen = new WeakSet<object>(),
  depth = 0,
): unknown {
  if (depth > 6) return "[MAX_DEPTH]";
  if (typeof value === "string") return sanitizeString(value);
  if (
    value === null ||
    value === undefined ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    const code = getErrorCode(value);
    return {
      name: value.name,
      message: sanitizeString(value.message),
      ...(code ? { code } : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, seen, depth + 1));
  }
  if (typeof value === "object") {
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_RE.test(k.replace(/[-_]/g, "")) || SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveData(v, seen, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function logEvent(
  level: LogLevel,
  event: string,
  data?: Record<string, unknown>,
): void {
  const sanitized = data
    ? (redactSensitiveData(data) as Record<string, unknown>)
    : {};
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...sanitized,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function logApiError(
  event: string,
  error: unknown,
  data?: Record<string, unknown>,
): void {
  const errorCode = error instanceof Error ? getErrorCode(error) : undefined;
  const errObj =
    error instanceof Error
      ? {
          errorName: error.name,
          errorMessage: sanitizeString(error.message),
          ...(errorCode ? { errorCode } : {}),
        }
      : { errorMessage: sanitizeString(String(error)) };
  logEvent("error", event, { ...data, ...errObj });
}

export function logAuthEvent(
  event: string,
  data?: Record<string, unknown>,
  level: LogLevel = "info",
): void {
  logEvent(level, event, data);
}

export function logAgentEvent(
  event: string,
  data?: Record<string, unknown>,
  level: LogLevel = "info",
): void {
  logEvent(level, event, data);
}

export function logRateLimitHit(data: {
  bucket: string;
  keyHash: string;
  limit: number;
  windowMs: number;
  retryAfterSec: number;
  scopeType: "ip" | "session";
}): void {
  logEvent("warn", "rate_limit.exceeded", data);
}
