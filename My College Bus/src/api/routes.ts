import { apiRequest } from "./client";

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
  evening = false
): Promise<RouteStop[]> {
  return apiRequest<RouteStop[]>(
    `/api/v1/routes/${routeId}/stops?evening=${evening}`,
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
  tripType = "MORNING"
): Promise<void> {
  return apiRequest<void>("/api/v1/me/route-pref", {
    method: "PUT",
    body: { routeId, stopId, tripType },
    auth: true,
  });
}