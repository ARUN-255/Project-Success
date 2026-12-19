import Constants from "expo-constants";
import * as Device from "expo-device";
import {
  AndroidImportance,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from "expo-notifications";
import { Platform } from "react-native";
import { ApiError } from "@/api/client";
import {
  deleteDeviceToken,
  registerDeviceToken,
  type DeviceTokenPayload,
} from "@/api/me";
import { getToken } from "@/api/session";
import {
  clearLastPushToken,
  getLastPushToken,
  saveLastPushToken,
} from "@/utils/settings";

export const ANDROID_BUS_UPDATES_CHANNEL_ID = "bus-updates";
export const ANDROID_BUS_UPDATES_CHANNEL_NAME = "Bus updates";
export const RATE_LIMIT_COOLDOWN_MS = 60_000;

export type PushLanguage = "en" | "ta";

export type SyncResult =
  | { status: "registered"; token: string }
  | { status: "skipped_logged_out" }
  | { status: "skipped_denied" }
  | { status: "skipped_rate_limited"; retryAfterMs: number }
  | { status: "skipped_no_token" }
  | { status: "error"; error: unknown };

export type PushServiceDeps = {
  getAuthToken: () => Promise<string | null>;
  getPermissionStatus: () => Promise<"granted" | "denied" | "undetermined">;
  getNativeToken: () => Promise<string | null>;
  registerToken: (payload: DeviceTokenPayload) => Promise<void>;
  deleteToken: (token: string) => Promise<void>;
  getCachedToken: () => Promise<string | null>;
  saveCachedToken: (token: string) => Promise<void>;
  clearCachedToken: () => Promise<void>;
  getAppVersion: () => string;
  getPlatform: () => "ANDROID" | "IOS" | "WEB";
  now: () => number;
};

let rateLimitUntilMs = 0;

export function resetPushRateLimitForTests(): void {
  rateLimitUntilMs = 0;
}

export async function ensureBusUpdatesChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await setNotificationChannelAsync(
    ANDROID_BUS_UPDATES_CHANNEL_ID,
    {
      name: ANDROID_BUS_UPDATES_CHANNEL_NAME,
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      sound: "default",
    }
  );
}

export async function getNotificationPermissionStatus(): Promise<
  "granted" | "denied" | "undetermined"
> {
  const { status } = await getPermissionsAsync();
  if (status === "granted") return "granted";
  if (status === "denied") return "denied";
  return "undetermined";
}

export async function requestNotificationPermission(): Promise<boolean> {
  await ensureBusUpdatesChannel();
  const { status: existing } = await getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return status === "granted";
}

export async function getNativeFcmToken(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) {
    return null;
  }
  const tokenObj = await getDevicePushTokenAsync();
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

export const defaultPushServiceDeps: PushServiceDeps = {
  getAuthToken: getToken,
  getPermissionStatus: getNotificationPermissionStatus,
  getNativeToken: getNativeFcmToken,
  registerToken: registerDeviceToken,
  deleteToken: deleteDeviceToken,
  getCachedToken: getLastPushToken,
  saveCachedToken: saveLastPushToken,
  clearCachedToken: clearLastPushToken,
  getAppVersion: getDefaultAppVersion,
  getPlatform: getDefaultPlatform,
  now: () => Date.now(),
};

/**
 * Registers or refreshes the native FCM device token with the backend.
 * Skips cleanly when logged out, when OS permission is not granted, or while
 * inside a 429 rate-limit cooldown window (never creates a retry storm).
 */
export async function syncDeviceToken(
  language: PushLanguage,
  options?: { tokenOverride?: string; deps?: PushServiceDeps }
): Promise<SyncResult> {
  const deps = options?.deps ?? defaultPushServiceDeps;

  const authToken = await deps.getAuthToken();
  if (!authToken) {
    return { status: "skipped_logged_out" };
  }

  const permission = await deps.getPermissionStatus();
  if (permission !== "granted") {
    return { status: "skipped_denied" };
  }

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
    if (!fcmToken) {
      return { status: "skipped_no_token" };
    }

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

/**
 * Best-effort unregistration called BEFORE clearing the student session on
 * logout. Never throws and never blocks logout.
 */
export async function unregisterDeviceTokenBeforeLogout(
  deps: Pick<
    PushServiceDeps,
    "getAuthToken" | "getCachedToken" | "getNativeToken" | "deleteToken" | "clearCachedToken"
  > = defaultPushServiceDeps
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
        // Ignore network/server errors so logout is never blocked
      }
    }
  } finally {
    try {
      await deps.clearCachedToken();
    } catch {
      // Ignore cleanup errors
    }
  }
}
