import { describe, expect, it } from "vitest";
import { resolveRouteSelection } from "../utils/trackingState";

describe("resolveRouteSelection", () => {
  it("returns null routeId when no preferences exist", () => {
    expect(resolveRouteSelection([], "MORNING")).toEqual({
      routeId: null,
      stopId: null,
      missingEveningPref: false,
    });
  });

  it("uses morning preference as fallback route and flags missing evening stop", () => {
    const prefs = [{ tripType: "MORNING" as const, routeId: 5, stopId: 12 }];
    expect(resolveRouteSelection(prefs, "EVENING")).toEqual({
      routeId: 5,
      stopId: null,
      missingEveningPref: true,
    });
  });

  it("supports separate morning and evening routes and stops", () => {
    const prefs = [
      { tripType: "MORNING" as const, routeId: 5, stopId: 12 },
      { tripType: "EVENING" as const, routeId: 8, stopId: 21 },
    ];
    expect(resolveRouteSelection(prefs, "MORNING")).toEqual({
      routeId: 5,
      stopId: 12,
      missingEveningPref: false,
    });
    expect(resolveRouteSelection(prefs, "EVENING")).toEqual({
      routeId: 8,
      stopId: 21,
      missingEveningPref: false,
    });
  });

  it("prefers explicit requestedRouteId when provided", () => {
    const prefs = [{ tripType: "MORNING" as const, routeId: 5, stopId: 12 }];
    expect(resolveRouteSelection(prefs, "MORNING", 9)).toEqual({
      routeId: 9,
      stopId: 12,
      missingEveningPref: false,
    });
  });
});
