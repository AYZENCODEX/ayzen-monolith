/**
 * lib/coaching-http.ts — one bounded HTTP path for every Okas (coaching) call.
 *
 * Before this, each caller did a bare `fetch(...)` with no signal, so:
 *  - if the API accepted the connection and then stalled (a slow query, a
 *    database failover, a half-open proxy socket) the promise never settled,
 *    and the Okas shell sat on "Loading workspace…" forever with no error and
 *    no retry;
 *  - a single dropped connection surfaced as a dead page instead of retrying
 *    once.
 *
 * This adds a hard per-attempt deadline and a bounded retry for idempotent
 * reads. It does not change any URL, header, body or response contract.
 */

export const COACHING_REQUEST_TIMEOUT_MS = 15_000;
export const COACHING_READ_RETRIES = 1;
export const COACHING_RETRY_DELAY_MS = 300;

/** Thrown when an attempt exceeds its deadline, so callers can show "slow" vs "broken". */
export class CoachingRequestTimeoutError extends Error {
  readonly code = "request_timeout";
  readonly timeoutMs: number;

  constructor(url: string, timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms: ${url}`);
    this.name = "CoachingRequestTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export interface BoundedFetchOptions {
  /** Per-attempt deadline. Default 15s. */
  timeoutMs?: number;
  /** Extra attempts after the first, for GET/HEAD only. Default 1. */
  retries?: number;
  /** Backoff between attempts. Default 300ms. */
  retryDelayMs?: number;
  /** Test seam; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  /** Test seam for waiting; defaults to setTimeout. */
  sleepImpl?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isIdempotent(method: string | undefined): boolean {
  const m = (method ?? "GET").toUpperCase();
  return m === "GET" || m === "HEAD";
}

function isAbortError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: string }).name === "AbortError";
}

/**
 * Fetch with a deadline and (for reads) one retry.
 *
 * The timeout is enforced with our own AbortController rather than
 * `AbortSignal.timeout`, because a caller-supplied `init.signal` has to keep
 * working: cancelling it must abort immediately and must NOT be retried.
 */
export async function boundedFetch(
  url: string,
  init: RequestInit = {},
  options: BoundedFetchOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? COACHING_REQUEST_TIMEOUT_MS;
  const retries = isIdempotent(init.method) ? Math.max(0, options.retries ?? COACHING_READ_RETRIES) : 0;
  const retryDelayMs = options.retryDelayMs ?? COACHING_RETRY_DELAY_MS;
  const doFetch = options.fetchImpl ?? globalThis.fetch;
  const sleep = options.sleepImpl ?? defaultSleep;
  const callerSignal = init.signal ?? undefined;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (callerSignal?.aborted) throw callerSignal.reason ?? new DOMException("Aborted", "AbortError");

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onCallerAbort = () => controller.abort();
    callerSignal?.addEventListener("abort", onCallerAbort, { once: true });

    try {
      return await doFetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (timedOut) {
        lastError = new CoachingRequestTimeoutError(url, timeoutMs);
      } else if (isAbortError(err) || callerSignal?.aborted) {
        // The caller cancelled: never retry, never rewrap.
        throw err;
      } else {
        // Network-level failure (offline, DNS, connection reset).
        lastError = err;
      }
      if (attempt < retries) await sleep(retryDelayMs);
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    }
  }

  throw lastError;
}
