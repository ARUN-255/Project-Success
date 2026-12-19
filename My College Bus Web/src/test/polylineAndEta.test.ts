import { describe, expect, it } from "vitest";
import {
  computeEtaDetails,
  computeMedianSpeedKmh,
  cumulativeDistancesMeters,
  decodePolyline,
  splitPolylineAtDistance,
} from "../utils/polyline";

describe("polyline and ETA helpers", () => {
  it("decodes an encoded polyline and splits travelled vs upcoming", () => {
    // Simple 3-point polyline encoded near Chennai
    const pts = decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
    expect(pts).toHaveLength(3);

    const cum = cumulativeDistancesMeters(pts);
    expect(cum[0]).toBe(0);
    expect(cum[2]).toBeGreaterThan(cum[1]);

    const mid = cum[1];
    const { travelled, upcoming } = splitPolylineAtDistance(pts, cum, mid);
    expect(travelled.length).toBeGreaterThanOrEqual(2);
    expect(upcoming.length).toBeGreaterThanOrEqual(2);
  });

  it("computes median speed with 10 km/h floor", () => {
    expect(computeMedianSpeedKmh([])).toBe(10);
    expect(computeMedianSpeedKmh([2, 4, 6])).toBe(10);
    expect(computeMedianSpeedKmh([20, 40, 30])).toBe(30);
  });

  it("computes ETA minutes and late/on-time status", () => {
    const now = new Date("2026-12-19T07:00:00");
    // 5 km at 30 km/h = 10 min -> arrives 07:10
    const onTime = computeEtaDetails(5000, 30, "07:10", now);
    expect(onTime.minutes).toBe(10);
    expect(onTime.statusKind).toBe("ontime");

    const lateRed = computeEtaDetails(5000, 30, "07:00", now);
    expect(lateRed.statusKind).toBe("late_red");
    expect(lateRed.lateMinutes).toBe(10);

    const early = computeEtaDetails(5000, 30, "07:20", now);
    expect(early.statusKind).toBe("early");
  });
});
