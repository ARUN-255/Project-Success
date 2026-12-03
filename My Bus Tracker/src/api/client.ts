import AsyncStorage from "@react-native-async-storage/async-storage";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

const TOKEN_KEY = "my_bus_tracker_token";
const DRIVER_KEY = "my_bus_tracker_driver";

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

export async function saveAuth(token: string, driver: StoredDriver) {
  await AsyncStorage.setItem(TOKEN_KEY, token);
  await AsyncStorage.setItem(DRIVER_KEY, JSON.stringify(driver));
}

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function getStoredDriver(): Promise<StoredDriver | null> {
  const raw = await AsyncStorage.getItem(DRIVER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredDriver;
  } catch {
    return null;
  }
}

export async function clearAuth() {
  await AsyncStorage.removeItem(TOKEN_KEY);
  await AsyncStorage.removeItem(DRIVER_KEY);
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

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR");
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