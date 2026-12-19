import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "../config/api";
import { emitUnauthorized, getToken } from "../utils/session";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  auth?: boolean;
  onUnauthorized?: () => void;
};

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, token, auth = false, onUnauthorized } = options;

  if (!API_BASE_URL) {
    throw new ApiError(0, "API URL is not configured.");
  }

  const resolvedToken = token ?? (auth ? getToken() : null);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (resolvedToken) {
    headers.Authorization = `Bearer ${resolvedToken}`;
  }

  try {
    const response = await fetchWithGetRetry(
      `${API_BASE_URL}${path}`,
      {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      },
      method,
    );

    const raw = await response.text();
    let parsed: unknown = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && auth) {
        emitUnauthorized();
        onUnauthorized?.();
      }
      const errObj =
        parsed && typeof parsed === "object"
          ? (parsed as Record<string, unknown>)
          : null;
      const serverMsg =
        errObj && typeof errObj.message === "string"
          ? errObj.message
          : `Request failed (${response.status})`;
      throw new ApiError(response.status, serverMsg);
    }

    return (parsed as T) ?? (undefined as T);
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(0, "Network error or request timed out.");
  } finally {
    window.clearTimeout(timer);
  }
}


const MAX_GET_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 250;

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithGetRetry(
  url: string,
  init: RequestInit,
  method: string,
): Promise<Response> {
  const canRetry = method.toUpperCase() === "GET";
  const maxAttempts = canRetry ? MAX_GET_RETRIES + 1 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, init);
      if (canRetry && attempt < maxAttempts - 1 && isRetryableStatus(res.status)) {
        await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (!canRetry || attempt >= maxAttempts - 1) throw err;
      await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt));
    }
  }
  throw lastError;
}
