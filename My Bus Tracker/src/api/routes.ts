import { apiRequest } from "./client";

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