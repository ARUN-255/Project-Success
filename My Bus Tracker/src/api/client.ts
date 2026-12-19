import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

const TOKEN_KEY = "my_bus_tracker_token";
const DRIVER_KEY = "my_bus_tracker_driver";
const DEVICE_ID_KEY = "my_bus_tracker_device_id";

export type StoredDriver = {
  driverId: number;
  name: string;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let stopTrackingHandler: (() => Promise<void>) | null = null;

export function registerStopTracking(fn: () => Promise<void>) {
  stopTrackingHandler = fn;
}

function generateUuidV4(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = generateUuidV4();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, created);
  return created;
}

export async function saveAuth(token: string, driver: StoredDriver) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(DRIVER_KEY, JSON.stringify(driver));
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getStoredDriver(): Promise<StoredDriver | null> {
  const raw = await SecureStore.getItemAsync(DRIVER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredDriver;
  } catch {
    return null;
  }
}

export async function clearAuth() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(DRIVER_KEY);
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.auth) {
    const token = await getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  let response: Response;
  try {
    const reqMethod = options.method ?? "GET";
    response = await fetchWithGetRetry(
      `${API_BASE_URL}${path}`,
      {
        method: reqMethod,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      },
      reqMethod,
    );
  } catch {
    throw new ApiError(0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 401 && options.auth) {
    await clearAuth();
    if (stopTrackingHandler) {
      await stopTrackingHandler().catch(() => {});
    }
    router.replace("/login");
    throw new ApiError(401, "Unauthorized");
  }

  const text = await response.text();
  let data: { message?: string } | null = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, data?.message ?? "Request failed");
  }

  return (data ?? undefined) as T;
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
