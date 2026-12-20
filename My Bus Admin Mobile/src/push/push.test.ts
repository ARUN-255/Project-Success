import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { version: "1.0.0" } },
}));
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));
vi.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  getDevicePushTokenAsync: vi.fn(),
}));
vi.mock("@/api/client", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
  apiRequest: vi.fn(),
}));
vi.mock("@/utils/session", () => ({
  getToken: vi.fn(),
  clearSession: vi.fn(),
}));

import { ApiError } from "@/api/client";
import {
  RATE_LIMIT_COOLDOWN_MS,
  resetAdminPushRateLimitForTests,
  syncAdminDeviceToken,
  unregisterAdminTokenBeforeLogout,
  type AdminPushServiceDeps,
} from "./pushService";
import { resolveAdminNotificationRoute } from "./routing";

function makeDeps(overrides: Partial<AdminPushServiceDeps> = {}): AdminPushServiceDeps {
  return {
    getAuthToken: vi.fn().mockResolvedValue("admin-jwt"),
    getPermissionStatus: vi.fn().mockResolvedValue("granted"),
    getNativeToken: vi.fn().mockResolvedValue("fcm-admin-123"),
    registerToken: vi.fn().mockResolvedValue(undefined),
    deleteToken: vi.fn().mockResolvedValue(undefined),
    getCachedToken: vi.fn().mockResolvedValue("fcm-admin-123"),
    saveCachedToken: vi.fn().mockResolvedValue(undefined),
    clearCachedToken: vi.fn().mockResolvedValue(undefined),
    getAppVersion: () => "1.0.0",
    getPlatform: () => "ANDROID",
    now: () => 1_000_000,
    ...overrides,
  };
}

describe("admin push token registration", () => {
  beforeEach(() => {
    resetAdminPushRateLimitForTests();
  });

  it("skips registration when logged out", async () => {
    const deps = makeDeps({ getAuthToken: vi.fn().mockResolvedValue(null) });
    const result = await syncAdminDeviceToken("en", { deps });
    expect(result.status).toBe("skipped_logged_out");
    expect(deps.registerToken).not.toHaveBeenCalled();
  });

  it("skips registration when permission is denied", async () => {
    const deps = makeDeps({ getPermissionStatus: vi.fn().mockResolvedValue("denied") });
    const result = await syncAdminDeviceToken("en", { deps });
    expect(result.status).toBe("skipped_denied");
    expect(deps.registerToken).not.toHaveBeenCalled();
  });

  it("registers native FCM token with platform, version, and language", async () => {
    const deps = makeDeps();
    const result = await syncAdminDeviceToken("ta", { deps });
    expect(result).toEqual({ status: "registered", token: "fcm-admin-123" });
    expect(deps.registerToken).toHaveBeenCalledWith({
      token: "fcm-admin-123",
      platform: "ANDROID",
      appVersion: "1.0.0",
      language: "ta",
    });
    expect(deps.saveCachedToken).toHaveBeenCalledWith("fcm-admin-123");
  });

  it("backs off on 429 rate limit", async () => {
    let clock = 10_000;
    const registerToken = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(429, "Too many requests"))
      .mockResolvedValueOnce(undefined);
    const deps = makeDeps({ registerToken, now: () => clock });

    expect((await syncAdminDeviceToken("en", { deps })).status).toBe("skipped_rate_limited");
    clock += 5_000;
    expect((await syncAdminDeviceToken("en", { deps })).status).toBe("skipped_rate_limited");
    clock += RATE_LIMIT_COOLDOWN_MS;
    expect((await syncAdminDeviceToken("en", { deps })).status).toBe("registered");
    expect(registerToken).toHaveBeenCalledTimes(2);
  });
});

describe("admin logout unregistration", () => {
  it("deletes token before clearing session and tolerates delete errors", async () => {
    const order: string[] = [];
    const deps = makeDeps({
      deleteToken: vi.fn().mockImplementation(async () => {
        order.push("delete");
        throw new Error("network down");
      }),
      clearCachedToken: vi.fn().mockImplementation(async () => {
        order.push("clearCached");
      }),
    });

    await unregisterAdminTokenBeforeLogout(deps);
    order.push("clearSession");

    expect(deps.deleteToken).toHaveBeenCalledWith("fcm-admin-123");
    expect(order).toEqual(["delete", "clearCached", "clearSession"]);
  });
});

describe("admin notification tap routing", () => {
  it("routes admin_not_running to dashboard alerts", () => {
    expect(
      resolveAdminNotificationRoute({
        type: "admin_not_running",
        routeId: "7",
        tripType: "MORNING",
      })
    ).toEqual({
      pathname: "/(tabs)",
      params: { focus: "alerts", routeId: "7", tripType: "MORNING" },
    });
  });

  it("routes admin_request to ops requests tab", () => {
    expect(
      resolveAdminNotificationRoute({
        type: "admin_request",
        routeId: "3",
        tripType: "EVENING",
      })
    ).toEqual({
      pathname: "/(tabs)/ops",
      params: { tab: "requests", routeId: "3", tripType: "EVENING" },
    });
  });

  it("falls back to dashboard for unknown payload", () => {
    expect(resolveAdminNotificationRoute({ type: "other" })).toEqual({
      pathname: "/(tabs)",
    });
    expect(resolveAdminNotificationRoute(null)).toEqual({
      pathname: "/(tabs)",
    });
  });
});
