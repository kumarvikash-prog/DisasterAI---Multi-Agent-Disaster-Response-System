/**
 * Typed fetch wrapper for the DisasterAI API.
 *
 * Rules:
 * - Always uses relative /api/v1 base path (Vite proxy in dev; same-origin FastAPI in prod).
 * - credentials: "same-origin" so HTTP-only cookies are sent automatically.
 * - Adds X-Requested-With: fetch header on all non-GET requests (CSRF protection).
 * - Normalises the backend error envelope into a typed ApiError.
 * - Single-flight refresh: a single /auth/refresh call is shared by all simultaneous 401s.
 *   If refresh succeeds, all queued requests retry once. If it fails, they all reject.
 */

const BASE = "/api/v1";

export interface ApiError {
  code: string;
  message: string;
  details: Record<string, unknown>;
  request_id: string;
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly error: ApiError;

  constructor(status: number, error: ApiError) {
    super(error.message);
    this.name = "ApiRequestError";
    this.status = status;
    this.error = error;
  }
}

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Shared promise while a refresh is in flight; null when idle. */
let _refreshPromise: Promise<void> | null = null;

async function _doRefresh(): Promise<void> {
  const resp = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-Requested-With": "fetch", "Content-Type": "application/json" },
  });
  if (!resp.ok) throw new Error("refresh_failed");
}

/**
 * Trigger a refresh, deduplicated across simultaneous callers.
 * All concurrent 401 retries share one /auth/refresh call.
 */
function refresh(): Promise<void> {
  if (!_refreshPromise) {
    _refreshPromise = _doRefresh().finally(() => {
      _refreshPromise = null;
    });
  }
  return _refreshPromise;
}

let _activeWakingRequests = 0;

function notifyServerWaking(isWaking: boolean) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("server:connection-state", {
        detail: { status: isWaking ? "waking" : "ready" },
      }),
    );
  }
}

async function request<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
  _isRetry = false,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extraHeaders,
  };

  /* CSRF: every non-GET must carry this header (server returns 403 without it) */
  if (method !== "GET") {
    headers["X-Requested-With"] = "fetch";
  }

  let triggeredWake = false;
  const wakeTimer = setTimeout(() => {
    triggeredWake = true;
    _activeWakingRequests += 1;
    notifyServerWaking(true);
  }, 8000);

  try {
    const response = await fetch(`${BASE}${path}`, {
      method,
      credentials: "same-origin",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    /* Cold start: cloud instance still booting returns 502/503/504 gateway statuses */
    if (
      (response.status === 502 || response.status === 503 || response.status === 504) &&
      !_isRetry
    ) {
      notifyServerWaking(true);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return request<T>(method, path, body, extraHeaders, true);
    }

    /* Single-flight refresh on 401 — skip on /auth/* paths to avoid loops */
    if (response.status === 401 && !_isRetry && !path.startsWith("/auth/")) {
      try {
        await refresh();
        return await request<T>(method, path, body, extraHeaders, true);
      } catch {
        /* Refresh failed — dispatch event so auth state redirects to login */
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("auth:session-expired", {
              detail: {
                path: window.location.pathname + window.location.search,
              },
            }),
          );
        }
      }
    }

    if (!response.ok) {
      const json = await response.json().catch(() => ({
        error: {
          code: "UNKNOWN_ERROR",
          message: `HTTP ${response.status}`,
          details: {},
          request_id: response.headers.get("x-request-id") ?? "",
        },
      }));
      throw new ApiRequestError(response.status, (json as { error: ApiError }).error);
    }

    /* 204 No Content — return undefined cast as T */
    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(wakeTimer);
    if (triggeredWake) {
      _activeWakingRequests = Math.max(0, _activeWakingRequests - 1);
      if (_activeWakingRequests === 0) {
        notifyServerWaking(false);
      }
    }
  }
}

export const apiClient = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown, extraHeaders?: Record<string, string>) =>
    request<T>("POST", path, body, extraHeaders),
  put: <T>(path: string, body?: unknown, extraHeaders?: Record<string, string>) =>
    request<T>("PUT", path, body, extraHeaders),
  patch: <T>(path: string, body?: unknown, extraHeaders?: Record<string, string>) =>
    request<T>("PATCH", path, body, extraHeaders),
  delete: <T>(path: string) => request<T>("DELETE", path),
};
