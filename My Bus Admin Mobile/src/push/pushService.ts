import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { adminApi } from "@/api/admin";
import { ApiError } from "@/api/client";
import { getToken } from "@/utils/session";

export const ANDROID_ADMIN_CHANNEL_ID = "bus-updates";
export const ANDROID_ADMIN_CHANNEL_NAME = "Admin bus alerts";
export const RATE_LIMIT_COOLDOWN_MS = 60_000;
const LAST_PUSH_TOKEN_KEY = "my_bus_admin_mobile_push_token";

export type PushLanguage = "en" | "ta";

export type AdminDeviceTokenPayload = {
  token: string;
  platform: "ANDROID" | "IOS" | "WEB";
  appVersion?: string;
  language?: PushLanguage;
};

export type SyncResult =
  | { status: "registered"; token: string }
  | { status: "skipped_logged_out" }
  | { status: "skipped_denied" }
  | { status: "skipped_rate_limited"; retryAfterMs: number }
  | { status: "skipped_no_token" }
  | { status: "error"; error: unknown };

export type AdminPushServiceDeps = {
  getAuthToken: () => Promise<string | null>;
  getPermissionStatus: () => Promise<"granted" | "denied" | "undetermined">;
  getNativeToken: () => Promise<string | null>;
  registerToken: (payload: AdminDeviceTokenPayload) => Promise<void>;
  deleteToken: (token: string) => Promise<void>;
  getCachedToken: () => Promise<string | null>;
  saveCachedToken: (token: string) => Promise<void>;
  clearCachedToken: () => Promise<void>;
  getAppVersion: () => string;
  getPlatform: () => "ANDROID" | "IOS" | "WEB";
  now: () => number;
};

let rateLimitUntilMs = 0;

export function resetAdminPushRateLimitForTests(): void {
  rateLimitUntilMs = 0;
}

export async function ensureAdminAlertsChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_ADMIN_CHANNEL_ID, {
    name: ANDROID_ADMIN_CHANNEL_NAME,
    importance: 4 as Notifications.AndroidImportance,
    vibrationPattern: [0, 250, 150, 250],
    sound: "default",
  });
}

export async function getAdminNotificationPermissionStatus(): Promise<
  "granted" | "denied" | "undetermined"
> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === "granted") return "granted";
  if (status === "denied") return "denied";
  return "undetermined";
}

export async function requestAdminNotificationPermission(): Promise<boolean> {
  await ensureAdminAlertsChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return status === "granted";
}

export async function getNativeAdminFcmToken(): Promise<string | null> {
  if (Platform.OS === "web") return null;
  const tokenObj = await Notifications.getDevicePushTokenAsync();
  const raw = tokenObj?.data;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

function getDefaultAppVersion(): string {
  return Constants.expoConfig?.version ?? "1.0.0";
}

function getDefaultPlatform(): "ANDROID" | "IOS" | "WEB" {
  if (Platform.OS === "ios") return "IOS";
  if (Platform.OS === "web") return "WEB";
  return "ANDROID";
}

async function getLastAdminPushToken(): Promise<string | null> {
  return SecureStore.getItemAsync(LAST_PUSH_TOKEN_KEY);
}

async function saveLastAdminPushToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(LAST_PUSH_TOKEN_KEY, token);
}

async function clearLastAdminPushToken(): Promise<void> {
  await SecureStore.deleteItemAsync(LAST_PUSH_TOKEN_KEY);
}

export const defaultAdminPushServiceDeps: AdminPushServiceDeps = {
  getAuthToken: getToken,
  getPermissionStatus: getAdminNotificationPermissionStatus,
  getNativeToken: getNativeAdminFcmToken,
  registerToken: (payload) => adminApi.registerDeviceToken(payload),
  deleteToken: (token) => adminApi.deleteDeviceToken(token),
  getCachedToken: getLastAdminPushToken,
  saveCachedToken: saveLastAdminPushToken,
  clearCachedToken: clearLastAdminPushToken,
  getAppVersion: getDefaultAppVersion,
  getPlatform: getDefaultPlatform,
  now: () => Date.now(),
};

export async function syncAdminDeviceToken(
  language: PushLanguage = "en",
  options?: { tokenOverride?: string; deps?: AdminPushServiceDeps }
): Promise<SyncResult> {
  const deps = options?.deps ?? defaultAdminPushServiceDeps;

  const authToken = await deps.getAuthToken();
  if (!authToken) return { status: "skipped_logged_out" };

  const permission = await deps.getPermissionStatus();
  if (permission !== "granted") return { status: "skipped_denied" };

  const nowMs = deps.now();
  if (nowMs < rateLimitUntilMs) {
    return {
      status: "skipped_rate_limited",
      retryAfterMs: rateLimitUntilMs - nowMs,
    };
  }

  try {
    const fcmToken =
      options?.tokenOverride?.trim() || (await deps.getNativeToken());
    if (!fcmToken) return { status: "skipped_no_token" };

    await deps.registerToken({
      token: fcmToken,
      platform: deps.getPlatform(),
      appVersion: deps.getAppVersion(),
      language,
    });
    await deps.saveCachedToken(fcmToken);
    return { status: "registered", token: fcmToken };
  } catch (err) {
    if (err instanceof ApiError && err.status === 429) {
      rateLimitUntilMs = deps.now() + RATE_LIMIT_COOLDOWN_MS;
      return {
        status: "skipped_rate_limited",
        retryAfterMs: RATE_LIMIT_COOLDOWN_MS,
      };
    }
    return { status: "error", error: err };
  }
}

export async function unregisterAdminTokenBeforeLogout(
  deps: Pick<
    AdminPushServiceDeps,
    | "getAuthToken"
    | "getCachedToken"
    | "getNativeToken"
    | "deleteToken"
    | "clearCachedToken"
  > = defaultAdminPushServiceDeps
): Promise<void> {
  try {
    const authToken = await deps.getAuthToken();
    if (!authToken) {
      await deps.clearCachedToken();
      return;
    }

    let token = await deps.getCachedToken();
    if (!token) {
      try {
        token = await deps.getNativeToken();
      } catch {
        token = null;
      }
    }

    if (token) {
      try {
        await deps.deleteToken(token);
      } catch {
        // Never block logout on network/server failure.
      }
    }
  } finally {
    try {
      await deps.clearCachedToken();
    } catch {
      // Ignore cleanup errors.
    }
  }
}
