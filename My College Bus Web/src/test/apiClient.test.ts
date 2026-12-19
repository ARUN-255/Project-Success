import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("apiRequest 401 handling", () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubEnv("VITE_API_URL", "https://api.example.com");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("clears session, records expired notice, and notifies listeners on 401", async () => {
    const { apiRequest, ApiError } = await import("../api/client");
    const {
      consumeSessionNotice,
      getToken,
      onUnauthorized,
      setToken,
    } = await import("../utils/session");

    setToken("jwt-test-token");
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      apiRequest("/api/v1/me/route-pref", { auth: true })
    ).rejects.toBeInstanceOf(ApiError);

    expect(getToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(consumeSessionNotice()).toBe("expired");
    unsubscribe();
  });
});
