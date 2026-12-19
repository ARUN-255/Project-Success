import { describe, expect, it } from "vitest";
import { deriveTrackingState } from "../utils/trackingState";

describe("deriveTrackingState", () => {
  const freshLive = {
    lat: 13.08,
    lon: 80.27,
    speedKmh: 28,
    accuracy: 10,
    source: "DRIVER",
    ageSeconds: 5,
    stale: false,
  };

  const staleLive = {
    ...freshLive,
    ageSeconds: 45,
    stale: true,
  };

  const runningTrip = {
    id: 1,
    routeId: 10,
    driverId: 2,
    tripType: "MORNING" as const,
    status: "RUNNING" as const,
    startedAt: "2026-12-19T02:00:00Z",
    endedAt: null,
    endedBy: null,
  };

  it("returns not_started when there is no trip and no ping", () => {
    expect(
      deriveTrackingState({
        live: null,
        activeTrip: null,
        wasLive: false,
        tripEnded: false,
      })
    ).toBe("not_started");
  });

  it("returns waiting_first_ping when trip is running with no ping yet", () => {
    expect(
      deriveTrackingState({
        live: null,
        activeTrip: runningTrip,
        wasLive: false,
        tripEnded: false,
      })
    ).toBe("waiting_first_ping");
  });

  it("returns live when ping is fresh", () => {
    expect(
      deriveTrackingState({
        live: freshLive,
        activeTrip: runningTrip,
        wasLive: true,
        tripEnded: false,
      })
    ).toBe("live");
  });

  it("returns signal_lost when ping is stale or older than 20s", () => {
    expect(
      deriveTrackingState({
        live: staleLive,
        activeTrip: runningTrip,
        wasLive: true,
        tripEnded: false,
      })
    ).toBe("signal_lost");

    expect(
      deriveTrackingState({
        live: { ...freshLive, ageSeconds: 25, stale: false },
        activeTrip: runningTrip,
        wasLive: true,
        tripEnded: false,
      })
    ).toBe("signal_lost");
  });

  it("returns trip_ended when trip ended after being live", () => {
    expect(
      deriveTrackingState({
        live: null,
        activeTrip: null,
        wasLive: true,
        tripEnded: false,
      })
    ).toBe("trip_ended");
  });
});
