import { test, vi } from "vitest";
vi.mock("@/api/client", () => ({ apiRequest: vi.fn() }));
import {
  computeMaxAdvanceMeters,
  cumulativeDistancesMeters,
  snapToPath,
  type LatLng,
} from "./polyline";

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

export function runPolylineTests(): void {
  // Out-and-back route: A (0m) -> B (300m) -> C (600m) -> B (900m) -> A (1200m)
  const a: LatLng = { lat: 13.0, lon: 80.0 };
  const b: LatLng = { lat: 13.0027, lon: 80.0 };
  const c: LatLng = { lat: 13.0054, lon: 80.0 };
  const path = [a, b, c, b, a];
  const cum = cumulativeDistancesMeters(path);

  // 1. First ping (lastProgressM = null) searches whole path and snaps closest
  const first = snapToPath(path, cum, 13.0001, 80.0, null, 50, 80);
  assert(!first.offRoute, "first ping should be on route");
  assert(first.progressM < 50, `expected near A (0m), got ${first.progressM}`);

  // 2. Forward cap prevents jumping to second pass of junction B (~900m)
  const maxAdv = computeMaxAdvanceMeters(30, 5); // max(400, 125) = 400m
  assert(maxAdv === 400, `expected 400m floor, got ${maxAdv}`);
  const pass1 = snapToPath(path, cum, b.lat, b.lon, first.progressM, 50, 80, maxAdv);
  assert(!pass1.offRoute, "pass1 should be on route");
  assert(
    pass1.progressM >= 250 && pass1.progressM <= 350,
    `expected first pass of B (~300m), got ${pass1.progressM}`
  );

  // 3. After turnaround C (~600m), ping at junction B snaps to second pass (~900m)
  const pass2 = snapToPath(path, cum, b.lat, b.lon, 650, 50, 80, maxAdv);
  assert(!pass2.offRoute, "pass2 should be on route");
  assert(
    pass2.progressM >= 850 && pass2.progressM <= 950,
    `expected second pass of B (~900m), got ${pass2.progressM}`
  );

  // 4. Ping > 80m away is off-route and preserves lastProgressM
  const off = snapToPath(path, cum, b.lat, 80.002, pass2.progressM, 50, 80, maxAdv);
  assert(off.offRoute, "expected offRoute when >80m away");
  assert(off.progressM === pass2.progressM, "offRoute should preserve progressM");
}

test("snapToPath handles out-and-back routes and off-route pings", () => {
  runPolylineTests();
});
