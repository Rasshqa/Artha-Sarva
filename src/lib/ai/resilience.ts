export const DEFAULT_AGENT_TIMEOUT_MS = 45_000;
export const DEFAULT_AGENT_MAX_RETRIES = 2;
export const DEFAULT_RETRY_BASE_DELAY_MS = 500;
export const DEFAULT_RETRY_MAX_DELAY_MS = 4_000;

export function resolveAgentTimeoutMs(override?: number): number {
  if (typeof override === "number" && Number.isFinite(override) && override > 0) {
    return Math.floor(override);
  }
  const envVal = Number(process.env.AGENT_RUN_TIMEOUT_MS);
  if (Number.isFinite(envVal) && envVal > 0) {
    return Math.floor(envVal);
  }
  return DEFAULT_AGENT_TIMEOUT_MS;
}

export function resolveAgentMaxRetries(override?: number): number {
  if (typeof override === "number" && Number.isFinite(override) && override >= 0) {
    return Math.min(5, Math.floor(override));
  }
  const envVal = Number(process.env.AGENT_MAX_RETRIES);
  if (Number.isFinite(envVal) && envVal >= 0) {
    return Math.min(5, Math.floor(envVal));
  }
  return DEFAULT_AGENT_MAX_RETRIES;
}

export function stripControlChars(input: string, preserveNewlines = false): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    const isNewlineOrTab = code === 9 || code === 10 || code === 13;
    if ((code < 32 && !(preserveNewlines && isNewlineOrTab)) || code === 127) {
      out += " ";
    } else {
      out += input[i];
    }
  }
  return out;
}

export function sanitizeProviderErrorMessage(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Kesalahan penyedia AI tidak diketahui";
  const cleaned = stripControlChars(raw, false).replace(/\s+/g, " ").trim();
  if (!cleaned) return "Kesalahan penyedia AI tidak diketahui";
  return cleaned.length > 260 ? `${cleaned.slice(0, 257)}...` : cleaned;
}

export function isTransientProviderError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }

  const candidate = error as {
    statusCode?: unknown;
    status?: unknown;
    code?: unknown;
    isRetryable?: unknown;
    message?: unknown;
  };

  if (candidate.isRetryable === true) {
    return true;
  }

  const statusNum =
    typeof candidate.statusCode === "number"
      ? candidate.statusCode
      : typeof candidate.status === "number"
        ? candidate.status
        : null;
  if (statusNum !== null && [408, 429, 500, 502, 503, 504].includes(statusNum)) {
    return true;
  }

  const code = typeof candidate.code === "string" ? candidate.code.toUpperCase() : "";
  if (["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"].includes(code)) {
    return true;
  }

  const message =
    typeof candidate.message === "string"
      ? candidate.message.toLowerCase()
      : String(error).toLowerCase();

  return (
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("quota") ||
    message.includes("resource exhausted") ||
    message.includes("resource_exhausted") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("overloaded") ||
    message.includes("temporarily unavailable") ||
    message.includes("service unavailable") ||
    message.includes("503") ||
    message.includes("502") ||
    message.includes("504") ||
    message.includes("econnreset") ||
    message.includes("fetch failed")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ProviderTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Waktu tunggu eksekusi AI habis (${timeoutMs} ms)`);
    this.name = "ProviderTimeoutError";
  }
}

export async function runWithTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ProviderTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function withTimeoutAndRetry<T>(
  fn: (context: { attempt: number; signal: AbortSignal }) => Promise<T>,
  options: {
    timeoutMs: number;
    maxRetries: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    deadlineAt?: number;
  },
): Promise<T> {
  const baseDelayMs = options.baseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;
  const maxDelayMs = options.maxDelayMs ?? DEFAULT_RETRY_MAX_DELAY_MS;
  const deadlineAt = options.deadlineAt ?? Date.now() + options.timeoutMs;
  const totalAttempts = options.maxRetries + 1;

  let lastError: unknown;
  for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) {
      throw new ProviderTimeoutError(options.timeoutMs);
    }

    try {
      return await runWithTimeout(remainingMs, (signal) =>
        fn({ attempt, signal }),
      );
    } catch (err) {
      lastError = err;
      if (err instanceof ProviderTimeoutError) {
        throw err;
      }
      const canRetry = attempt < totalAttempts && isTransientProviderError(err);
      if (!canRetry) {
        throw err;
      }
      const expDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(100, Math.max(1, Math.floor(expDelay * 0.2))));
      const delayMs = Math.min(expDelay + jitter, Math.max(0, deadlineAt - Date.now()));
      if (delayMs <= 0) {
        throw new ProviderTimeoutError(options.timeoutMs);
      }
      await sleep(delayMs);
    }
  }

  throw lastError;
}
