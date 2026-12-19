import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("apiRequest GET-only retry resilience", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_URL", "https://api.example.com");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("retries transient 503 responses on GET requests up to 2 times", async () => {
    const { apiRequest } = await import("../api/client");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("bad", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const result = await apiRequest<{ ok: boolean }>("/api/v1/colleges", { method: "GET" });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never retries POST requests on transient 503 errors", async () => {
    const { apiRequest } = await import("../api/client");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ message: "unavailable" }), { status: 503 }));

    await expect(
      apiRequest("/api/v1/trips/start", { method: "POST", body: { routeId: 1 } }),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
