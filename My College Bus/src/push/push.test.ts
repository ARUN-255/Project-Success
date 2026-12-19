import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { version: "1.0.0" } },
}));
vi.mock("expo-device", () => ({ isDevice: true }));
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
vi.mock("@/api/session", () => ({
  getToken: vi.fn(),
  clearSession: vi.fn(),
}));
vi.mock("@/utils/settings", () => ({
  getLastPushToken: vi.fn(),
  saveLastPushToken: vi.fn(),
  clearLastPushToken: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { applyOptimisticPrefsToggle } from "./prefs";
import {
  RATE_LIMIT_COOLDOWN_MS,
  resetPushRateLimitForTests,
  syncDeviceToken,
  unregisterDeviceTokenBeforeLogout,
  type PushServiceDeps,
} from "./pushService";
import { resolveNotificationRoute } from "./routing";

function makeDeps(overrides: Partial<PushServiceDeps> = {}): PushServiceDeps {
  return {
    getAuthToken: vi.fn().mockResolvedValue("jwt-token"),
    getPermissionStatus: vi.fn().mockResolvedValue("granted"),
    getNativeToken: vi.fn().mockResolvedValue("fcm-token-123"),
    registerToken: vi.fn().mockResolvedValue(undefined),
    deleteToken: vi.fn().mockResolvedValue(undefined),
    getCachedToken: vi.fn().mockResolvedValue("fcm-token-123"),
    saveCachedToken: vi.fn().mockResolvedValue(undefined),
    clearCachedToken: vi.fn().mockResolvedValue(undefined),
    getAppVersion: () => "1.0.0",
    getPlatform: () => "ANDROID",
    now: () => 1_000_000,
    ...overrides,
  };
}

describe("push token registration", () => {
  beforeEach(() => {
    resetPushRateLimitForTests();
  });

  it("skips registration when logged out", async () => {
    const deps = makeDeps({
      getAuthToken: vi.fn().mockResolvedValue(null),
    });

    const result = await syncDeviceToken("en", { deps });

    expect(result.status).toBe("skipped_logged_out");
    expect(deps.registerToken).not.toHaveBeenCalled();
    expect(deps.getNativeToken).not.toHaveBeenCalled();
  });

  it("skips registration when permission is denied", async () => {
    const deps = makeDeps({
      getPermissionStatus: vi.fn().mockResolvedValue("denied"),
    });

    const result = await syncDeviceToken("ta", { deps });

    expect(result.status).toBe("skipped_denied");
    expect(deps.registerToken).not.toHaveBeenCalled();
    expect(deps.getNativeToken).not.toHaveBeenCalled();
  });

  it("registers native FCM token with platform, version, and language", async () => {
    const deps = makeDeps();

    const result = await syncDeviceToken("ta", { deps });

    expect(result).toEqual({ status: "registered", token: "fcm-token-123" });
    expect(deps.registerToken).toHaveBeenCalledWith({
      token: "fcm-token-123",
      platform: "ANDROID",
      appVersion: "1.0.0",
      language: "ta",
    });
    expect(deps.saveCachedToken).toHaveBeenCalledWith("fcm-token-123");
  });

  it("backs off on 429 rate limit without retrying immediately", async () => {
    let clock = 10_000;
    const registerToken = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(429, "Too many requests"))
      .mockResolvedValueOnce(undefined);
    const deps = makeDeps({
      registerToken,
      now: () => clock,
    });

    const first = await syncDeviceToken("en", { deps });
    expect(first.status).toBe("skipped_rate_limited");
    expect(registerToken).toHaveBeenCalledTimes(1);

    clock += 5_000;
    const second = await syncDeviceToken("en", { deps });
    expect(second.status).toBe("skipped_rate_limited");
    expect(registerToken).toHaveBeenCalledTimes(1);

    clock += RATE_LIMIT_COOLDOWN_MS;
    const third = await syncDeviceToken("en", { deps });
    expect(third.status).toBe("registered");
    expect(registerToken).toHaveBeenCalledTimes(2);
  });
});

describe("logout unregistration", () => {
  it("calls DELETE before clearing session and continues when DELETE fails", async () => {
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

    await expect(
      unregisterDeviceTokenBeforeLogout(deps)
    ).resolves.toBeUndefined();
    order.push("clearSession");

    expect(deps.deleteToken).toHaveBeenCalledWith("fcm-token-123");
    expect(order).toEqual(["delete", "clearCached", "clearSession"]);
  });
});

describe("notification payload-to-route mapping", () => {
  it("maps started payload to /track with routeId and tripType", () => {
    expect(
      resolveNotificationRoute({
        type: "started",
        tripId: "10",
        routeId: "4",
        tripType: "MORNING",
      })
    ).toEqual({
      pathname: "/track",
      params: { routeId: "4", trip: "MORNING" },
    });
  });

  it("maps near payload to /track with routeId and stopId (even without tripType)", () => {
    expect(
      resolveNotificationRoute({
        type: "near",
        tripId: "10",
        routeId: "4",
        stopId: "22",
      })
    ).toEqual({
      pathname: "/track",
      params: { routeId: "4", stopId: "22" },
    });
  });

  it("maps not_running payload to /schedule", () => {
    expect(
      resolveNotificationRoute({
        type: "not_running",
        routeId: "4",
        tripType: "EVENING",
        alertDate: "2026-12-19",
      })
    ).toEqual({
      pathname: "/schedule",
      params: { routeId: "4", trip: "EVENING", alertDate: "2026-12-19" },
    });
  });

  it("falls back to /home for unknown type or missing routeId", () => {
    expect(resolveNotificationRoute({ type: "weird", routeId: "4" })).toEqual({
      pathname: "/home",
    });
    expect(resolveNotificationRoute({ type: "started" })).toEqual({
      pathname: "/home",
    });
    expect(resolveNotificationRoute(null)).toEqual({ pathname: "/home" });
  });
});

describe("notification prefs optimistic rollback", () => {
  const basePrefs = {
    busStarted: true,
    busNearStop: true,
    busNotRunning: false,
    announcements: true,
  };

  it("commits updated prefs when PATCH succeeds", async () => {
    const persist = vi.fn().mockResolvedValue({
      notifyStarted: false,
      notifyNear: true,
      notifyNotRunning: false,
      notifyAnnouncements: true,
    });

    const result = await applyOptimisticPrefsToggle(
      basePrefs,
      "busStarted",
      persist
    );

    expect(persist).toHaveBeenCalledWith({ notifyStarted: false });
    expect(result).toEqual({
      ok: true,
      next: { busStarted: false, busNearStop: true, busNotRunning: false, announcements: true },
    });
  });

  it("rolls back to previous prefs when PATCH fails", async () => {
    const persist = vi.fn().mockRejectedValue(new Error("server error"));

    const result = await applyOptimisticPrefsToggle(
      basePrefs,
      "busNearStop",
      persist
    );

    expect(persist).toHaveBeenCalledWith({ notifyNear: false });
    expect(result.ok).toBe(false);
    expect(result.next).toEqual(basePrefs);
  });
});

describe("near payload includes tripType", () => {
  it("routes near notifications with tripType to /track with trip param", () => {
    expect(
      resolveNotificationRoute({
        type: "near",
        routeId: "12",
        stopId: "5",
        tripType: "EVENING",
      })
    ).toEqual({
      pathname: "/track",
      params: { routeId: "12", trip: "EVENING", stopId: "5" },
    });
  });
});

describe("announcement notification routing", () => {
  it("routes announcement notifications to /announcements with announcementId", () => {
    expect(
      resolveNotificationRoute({ type: "announcement", announcementId: "42" })
    ).toEqual({
      pathname: "/announcements",
      params: { announcementId: "42" },
    });
  });

  it("routes announcement notifications without id to /announcements", () => {
    expect(resolveNotificationRoute({ type: "announcement" })).toEqual({
      pathname: "/announcements",
    });
  });
});
