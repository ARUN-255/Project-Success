import { apiRequest } from "./client";

export type TripResponse = {
  id: number;
  routeId: number;
  driverId: number | null;
  tripType: "MORNING" | "EVENING";
  status: "RUNNING" | "ENDED" | "AUTO_ENDED";
  startedAt: string;
  endedAt: string | null;
  endedBy: "DRIVER" | "AUTO" | "ADMIN" | null;
};

export async function startTrip(
  routeId: number,
  deviceId = "android-device"
): Promise<TripResponse> {
  return apiRequest<TripResponse>("/api/v1/trips/start", {
    method: "POST",
    auth: true,
    body: { routeId, deviceId },
  });
}

export async function endTrip(tripId: number): Promise<TripResponse> {
  return apiRequest<TripResponse>(`/api/v1/trips/${tripId}/end`, {
    method: "POST",
    auth: true,
  });
}

export async function getActiveTrip(
  routeId: number
): Promise<TripResponse | null> {
  return apiRequest<TripResponse | null>(
    `/api/v1/trips/active?routeId=${routeId}`,
    { auth: true }
  );
}