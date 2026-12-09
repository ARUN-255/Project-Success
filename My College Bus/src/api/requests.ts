import { apiRequest } from "./client";
import type { TripType } from "./routes";

export type BusRequestResponse = {
  id: number;
  studentId: number;
  routeId: number;
  tripId: number | null;
  requestDate: string;
  tripType: TripType;
  routeRequestCount: number;
  createdAt: string;
};

export type RequestCountResponse = {
  count: number;
};

export function createBusRequest(
  routeId: number,
  tripType: TripType
): Promise<BusRequestResponse> {
  return apiRequest<BusRequestResponse>("/api/v1/requests", {
    method: "POST",
    auth: true,
    body: { routeId, tripType },
  });
}

export function getBusRequestCount(
  routeId: number,
  tripType: TripType
): Promise<RequestCountResponse> {
  return apiRequest<RequestCountResponse>(
    `/api/v1/requests/count?routeId=${routeId}&tripType=${tripType}`,
    { auth: true }
  );
}
