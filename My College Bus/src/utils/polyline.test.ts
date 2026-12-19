import { describe, expect, it, vi } from "vitest";
vi.mock("@/api/client", () => ({ apiRequest: vi.fn() }));
import {
  computeMaxAdvanceMeters,
  cumulativeDistancesMeters,
  snapToPath,
  type LatLng,
} from "./polyline";

// Out-and-back route: A (0m) -> B (300m) -> C (600m) -> B (900m) -> A (1200m)
const A: LatLng = { lat: 13.0, lon: 80.0 };
const B: LatLng = { lat: 13.0027, lon: 80.0 };
const C: LatLng = { lat: 13.0054, lon: 80.0 };
const OUT_AND_BACK_PATH = [A, B, C, B, A];

describe("polyline snapping and distance helpers", () => {
  it("computes monotonically increasing cumulative distances for an out-and-back route", () => {
    const cum = cumulativeDistancesMeters(OUT_AND_BACK_PATH);
    expect(cum).toHaveLength(OUT_AND_BACK_PATH.length);
    expect(cum[0]).toBe(0);
    expect(cum[1]).toBeGreaterThan(250);
    expect(cum[1]).toBeLessThan(350);
    expect(cum[2]).toBeGreaterThan(550);
    expect(cum[2]).toBeLessThan(650);
    expect(cum[3]).toBeGreaterThan(850);
    expect(cum[3]).toBeLessThan(950);
    expect(cum[4]).toBeGreaterThan(1150);
    expect(cum[4]).toBeLessThan(1250);
  });

  it("enforces the 400m minimum floor in computeMaxAdvanceMeters", () => {
    expect(computeMaxAdvanceMeters(30, 5)).toBe(400);
    expect(computeMaxAdvanceMeters(30, 60)).toBeGreaterThan(400);
  });

  it("searches the full path on the initial ping when lastProgressM is null", () => {
    const cum = cumulativeDistancesMeters(OUT_AND_BACK_PATH);
    const first = snapToPath(OUT_AND_BACK_PATH, cum, 13.0001, 80.0, null, 50, 80);
    expect(first.offRoute).toBe(false);
    expect(first.progressM).toBeLessThan(50);
  });

  it("snaps to the first pass of a shared junction when moving outbound", () => {
    const cum = cumulativeDistancesMeters(OUT_AND_BACK_PATH);
    const maxAdv = computeMaxAdvanceMeters(30, 5);
    const pass1 = snapToPath(OUT_AND_BACK_PATH, cum, B.lat, B.lon, 11, 50, 80, maxAdv);
    expect(pass1.offRoute).toBe(false);
    expect(pass1.progressM).toBeGreaterThanOrEqual(250);
    expect(pass1.progressM).toBeLessThanOrEqual(350);
  });

  it("snaps to the second pass of a shared junction after the turnaround", () => {
    const cum = cumulativeDistancesMeters(OUT_AND_BACK_PATH);
    const maxAdv = computeMaxAdvanceMeters(30, 5);
    const pass2 = snapToPath(OUT_AND_BACK_PATH, cum, B.lat, B.lon, 650, 50, 80, maxAdv);
    expect(pass2.offRoute).toBe(false);
    expect(pass2.progressM).toBeGreaterThanOrEqual(850);
    expect(pass2.progressM).toBeLessThanOrEqual(950);
  });

  it("marks pings more than 80m away as off-route and preserves lastProgressM", () => {
    const cum = cumulativeDistancesMeters(OUT_AND_BACK_PATH);
    const maxAdv = computeMaxAdvanceMeters(30, 5);
    const lastProgress = 900;
    const off = snapToPath(OUT_AND_BACK_PATH, cum, B.lat, 80.002, lastProgress, 50, 80, maxAdv);
    expect(off.offRoute).toBe(true);
    expect(off.progressM).toBe(lastProgress);
  });
});
