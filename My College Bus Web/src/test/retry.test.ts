import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../api/client";

describe("apiRequest GET-only retry resilience", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries transient 503 responses on GET requests up to 2 times", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("bad", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const result = await apiRequest<{ ok: boolean }>("/api/v1/colleges", { method: "GET" });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never retries POST requests on transient 503 errors", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ message: "unavailable" }), { status: 503 }));

    await expect(
      apiRequest("/api/v1/trips/start", { method: "POST", body: { routeId: 1 } }),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
