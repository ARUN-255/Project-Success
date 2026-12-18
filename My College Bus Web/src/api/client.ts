import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "../config/api";
import { clearSession, getToken } from "../utils/session";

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
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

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
      if (response.status === 401 && auth) {
        clearSession();
        onUnauthorized?.();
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
    window.clearTimeout(timer);
  }
}
