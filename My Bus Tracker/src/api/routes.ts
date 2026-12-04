import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiRequest } from "./client";

const LAST_ROUTE_KEY = "my_bus_tracker_last_route_id";

type RawRoute = {
  id: number;
  busId: number;
  name: string;
  active: boolean;
};

type RawBus = {
  id: number;
  busNumber: string;
  registrationNumber: string;
  busType: "AC" | "NON_AC";
  photoUrl?: string | null;
};

export type RouteWithBus = {
  id: number;
  busId: number;
  name: string;
  active: boolean;
  busNumber: string;
  registrationNumber: string;
  busType: "AC" | "NON_AC";
  photoUrl: string | null;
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

export async function saveLastRouteId(routeId: number) {
  await AsyncStorage.setItem(LAST_ROUTE_KEY, String(routeId));
}

export async function getLastRouteId(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(LAST_ROUTE_KEY);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isNaN(parsed) ? null : parsed;
}

export async function fetchRoutesWithBuses(): Promise<RouteWithBus[]> {
  const [routes, busesResponse] = await Promise.all([
    apiRequest<RawRoute[]>("/api/v1/routes", { auth: true }),
    apiRequest<RawBus[] | { content?: RawBus[] }>("/api/v1/buses", {
      auth: true,
    }),
  ]);

  const busList = Array.isArray(busesResponse)
    ? busesResponse
    : busesResponse?.content ?? [];

  const busMap = new Map<number, RawBus>();
  for (const bus of busList) {
    busMap.set(bus.id, bus);
  }

  return routes.map((route) => {
    const bus = busMap.get(route.busId);
    return {
      id: route.id,
      busId: route.busId,
      name: route.name,
      active: route.active,
      busNumber: bus?.busNumber ?? `#${route.busId}`,
      registrationNumber: bus?.registrationNumber ?? "-",
      busType: bus?.busType ?? "NON_AC",
      photoUrl: bus?.photoUrl ?? null,
    };
  });
}

export async function fetchRouteStops(
  routeId: number,
  evening: boolean
): Promise<RouteStop[]> {
  return apiRequest<RouteStop[]>(
    `/api/v1/routes/${routeId}/stops?evening=${evening}`,
    { auth: true }
  );
}

export async function fetchRequestCount(routeId: number): Promise<number> {
  try {
    const res = await apiRequest<number | { count?: number; requestCount?: number }>(
      `/api/v1/requests/count?routeId=${routeId}`,
      { auth: true }
    );
    if (typeof res === "number") return res;
    return res?.count ?? res?.requestCount ?? 0;
  } catch {
    return 0;
  }
}