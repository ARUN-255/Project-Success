import { apiRequest } from "./client";

export type TripType = "MORNING" | "EVENING";

export type RouteItem = {
  id: number;
  busId: number;
  name: string;
  active: boolean;
};

export type RouteStop = {
  stopId: number;
  stopName: string;
  latitude: number;
  longitude: number;
  sequenceOrder: number;
  morningTime: string;
  eveningTime: string;
  typicalArrival?: string | null;
  sampleCount?: number | null;
  typicalDelayMinutes?: number | null;
};

export type StopPathDistance = {
  stopId: number;
  distanceAlongM: number | null;
};

export type RoutePathResponse = {
  routeId: number;
  tripType: TripType;
  polyline: string;
  lengthM: number;
  stops: StopPathDistance[];
};

export type BusItem = {
  id: number;
  collegeId: number;
  busNumber: string;
  registrationNumber: string;
  busType: string;
  photoUrl: string | null;
  active: boolean;
};

export type RoutePref = {
  tripType: string;
  routeId: number;
  stopId: number;
};

export function getRoutes(): Promise<RouteItem[]> {
  return apiRequest<RouteItem[]>("/api/v1/routes", { auth: true });
}

export function getRouteStops(
  routeId: number,
  tripOrEvening: TripType | boolean = "MORNING"
): Promise<RouteStop[]> {
  const query =
    typeof tripOrEvening === "boolean"
      ? `evening=${tripOrEvening}`
      : `trip=${tripOrEvening}`;
  return apiRequest<RouteStop[]>(
    `/api/v1/routes/${routeId}/stops?${query}`,
    { auth: true }
  );
}

export function getRoutePath(
  routeId: number,
  trip: TripType
): Promise<RoutePathResponse> {
  return apiRequest<RoutePathResponse>(
    `/api/v1/routes/${routeId}/path?trip=${trip}`,
    { auth: true }
  );
}

export function getBuses(): Promise<BusItem[]> {
  return apiRequest<BusItem[]>("/api/v1/buses", { auth: true });
}

export function getMyRoutePref(): Promise<RoutePref[]> {
  return apiRequest<RoutePref[]>("/api/v1/me/route-pref", { auth: true });
}

export function saveMyRoutePref(
  routeId: number,
  stopId: number,
  tripType: TripType = "MORNING"
): Promise<void> {
  return apiRequest<void>("/api/v1/me/route-pref", {
    method: "PUT",
    body: { routeId, stopId, tripType },
    auth: true,
  });
}
export type ActiveTripResponse = {
  id: number;
  routeId: number;
  driverId: number | null;
  tripType: TripType;
  status: "RUNNING" | "ENDED";
  startedAt: string;
  endedAt: string | null;
  endedBy: string | null;
};

export async function getActiveTrip(
  routeId: number
): Promise<ActiveTripResponse | null> {
  const res = await apiRequest<ActiveTripResponse | undefined>(
    `/api/v1/trips/active?routeId=${routeId}`,
    { auth: true }
  );
  return res ?? null;
}
