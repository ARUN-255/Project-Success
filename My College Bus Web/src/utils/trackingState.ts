import type {
  ActiveTripResponse,
  LiveLocationResponse,
  RoutePref,
  TripType,
} from "../api/endpoints";

export type TrackingUiState =
  | "not_started"
  | "waiting_first_ping"
  | "live"
  | "signal_lost"
  | "trip_ended";

export const POLL_BASE_MS = 5000;
export const POLL_BACKOFF_STEPS_MS = [5000, 10000, 20000] as const;
export const SIGNAL_LOST_SECONDS = 20;

export function formatLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function resolveDefaultTripType(now = new Date()): TripType {
  return now.getHours() < 12 ? "MORNING" : "EVENING";
}

export function resolveRouteSelection(
  prefs: RoutePref[],
  tripType: TripType,
  requestedRouteId?: number | null
): {
  routeId: number | null;
  stopId: number | null;
  missingEveningPref: boolean;
} {
  const morningPref = prefs.find((p) => p.tripType === "MORNING");
  const activePref = prefs.find((p) => p.tripType === tripType);
  const routeId =
    requestedRouteId && requestedRouteId > 0
      ? requestedRouteId
      : activePref?.routeId ?? morningPref?.routeId ?? null;

  if (!routeId) {
    return { routeId: null, stopId: null, missingEveningPref: false };
  }

  if (tripType === "EVENING" && !activePref) {
    return { routeId, stopId: null, missingEveningPref: true };
  }

  return {
    routeId,
    stopId: activePref?.stopId ?? null,
    missingEveningPref: false,
  };
}

export function deriveTrackingState(input: {
  live: LiveLocationResponse | null;
  activeTrip: ActiveTripResponse | null;
  wasLive: boolean;
  tripEnded: boolean;
}): TrackingUiState {
  const { live, activeTrip, wasLive, tripEnded } = input;
  if (tripEnded || (wasLive && !live && !activeTrip)) {
    return "trip_ended";
  }
  if (!live) {
    if (activeTrip && activeTrip.status === "RUNNING") {
      return "waiting_first_ping";
    }
    return "not_started";
  }
  if (live.stale || live.ageSeconds > SIGNAL_LOST_SECONDS) {
    return "signal_lost";
  }
  return "live";
}
