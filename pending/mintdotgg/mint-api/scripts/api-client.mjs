const DEFAULT_BASE_URL = "https://api.mint.gg/v1";
// The API key is only ever sent to this origin.
const MINT_API_ORIGIN = "https://api.mint.gg";
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const TERMINAL_STATUSES = new Set([
  "preview_ready",
  "succeeded",
  "partially_succeeded",
  "failed",
  "canceled",
]);
// Statuses that need a decision outside the poller, such as resolving billing.
const PAUSE_STATUSES = new Set(["billing_required"]);

function assertMintBaseUrl(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("MINT_API_BASE_URL must be a valid URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("MINT_API_BASE_URL must use HTTPS.");
  }
  if (parsed.origin !== MINT_API_ORIGIN) {
    throw new Error(`The Mint API key is only sent to ${MINT_API_ORIGIN}.`);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("MINT_API_BASE_URL must not include credentials, a query, or a fragment.");
  }
  return parsed.href.replace(/\/$/, "");
}

export function readMintApiConfig(env = process.env) {
  const apiKey = env.MINT_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("MINT_API_KEY is required in the environment.");
  }
  const baseUrl = assertMintBaseUrl(env.MINT_API_BASE_URL || DEFAULT_BASE_URL);
  return { apiKey, baseUrl };
}

export async function mintApiRequest(pathname, options = {}) {
  const config = options.config || readMintApiConfig(options.env);
  if (!config?.apiKey) {
    throw new Error("A Mint API key is required.");
  }
  const baseUrl = assertMintBaseUrl(config.baseUrl || DEFAULT_BASE_URL);
  if (typeof pathname !== "string" || !pathname.startsWith("/")) {
    throw new Error("Mint API paths must start with '/'.");
  }
  const url = new URL(`${baseUrl}${pathname}`);
  if (url.origin !== MINT_API_ORIGIN) {
    throw new Error(`The Mint API key is only sent to ${MINT_API_ORIGIN}.`);
  }
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const response = await fetchImpl(url.href, {
    method: options.method || "GET",
    // Never follow a redirect with the API key attached.
    redirect: "error",
    signal: options.signal ?? AbortSignal.timeout(requestTimeoutMs),
    headers: {
      // Caller headers come first so they cannot replace authentication.
      ...options.headers,
      Accept: "application/json",
      Authorization: `Bearer ${config.apiKey}`,
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(options.idempotencyKey
        ? { "Idempotency-Key": options.idempotencyKey }
        : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { detail: text.slice(0, 500) };
    }
  }
  const requestId = response.headers.get("x-request-id");
  const rateLimit = {
    limit: response.headers.get("x-ratelimit-limit"),
    remaining: response.headers.get("x-ratelimit-remaining"),
    resetAt: response.headers.get("x-ratelimit-reset"),
  };
  if (!response.ok) {
    const detail = body?.detail || body?.title || response.statusText;
    const error = new Error(`Mint API ${response.status}: ${detail}`);
    error.status = response.status;
    error.retryAfter = response.headers.get("retry-after");
    error.requestId = requestId;
    error.rateLimit = rateLimit;
    error.problem = body;
    error.validationErrors = Array.isArray(body?.errors) ? body.errors : [];
    throw error;
  }
  return { body, response, requestId, rateLimit };
}

export function isTerminalOperation(operation) {
  return TERMINAL_STATUSES.has(operation?.status);
}

export function isPausedOperation(operation) {
  return PAUSE_STATUSES.has(operation?.status);
}

function retryAfterMs(value, nowMs) {
  if (value === null || value === undefined || value === "") return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}

function timeoutError(operationId, cause) {
  const error = new Error(`Timed out waiting for Mint operation ${operationId}.`);
  if (cause) error.cause = cause;
  return error;
}

// Polls until the operation is terminal or paused (for example billing_required),
// within one overall deadline that also bounds each request and each wait.
export async function pollMintOperation(operationId, options = {}) {
  if (!operationId || !/^[A-Za-z0-9_-]+$/.test(operationId)) {
    throw new Error("A valid operation ID is required.");
  }
  const timeoutMs = options.timeoutMs ?? 30 * 60 * 1_000;
  const maxDelayMs = options.maxDelayMs ?? 15_000;
  const initialDelayMs = options.initialDelayMs ?? 2_000;
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const sleep = options.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const now = options.now || Date.now;
  const deadline = now() + timeoutMs;
  let delayMs = initialDelayMs;

  while (true) {
    const remaining = deadline - now();
    if (remaining <= 0) throw timeoutError(operationId);
    let body;
    try {
      ({ body } = await mintApiRequest(`/operations/${operationId}`, {
        ...options,
        requestTimeoutMs: Math.min(requestTimeoutMs, remaining),
      }));
    } catch (error) {
      if (error?.status !== 429) throw error;
      const waitMs = retryAfterMs(error.retryAfter, now()) ?? delayMs;
      if (waitMs >= deadline - now()) throw timeoutError(operationId, error);
      await sleep(waitMs);
      continue;
    }
    if (isTerminalOperation(body) || isPausedOperation(body)) return body;
    const left = deadline - now();
    if (left <= 0) throw timeoutError(operationId);
    await sleep(Math.min(delayMs, left));
    delayMs = Math.min(maxDelayMs, Math.ceil(delayMs * 1.6));
  }
}
