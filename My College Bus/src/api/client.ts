import { router } from "expo-router";
import { clearSession, getToken } from "./session";

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 10000;
let handlingUnauthorized = false;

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
};

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, token, auth = false } = options;

  if (!BASE_URL) {
    throw new ApiError(0, "API URL is not configured.");
  }

  const resolvedToken = token ?? (auth ? await getToken() : null);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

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
      `${BASE_URL}${path}`,
      {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      },
      method,
    );

    const raw = await response.text();
    let parsed: Record<string, unknown> | null = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && auth && !handlingUnauthorized) {
        handlingUnauthorized = true;
        try {
          await clearSession();
          router.replace("/college");
        } finally {
          setTimeout(() => {
            handlingUnauthorized = false;
          }, 1500);
        }
      }
      const serverMsg =
        parsed && typeof parsed.message === "string"
          ? parsed.message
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
    clearTimeout(timer);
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
