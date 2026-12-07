import { apiRequest } from "./client";

export type LiveLocationResponse = {
  lat: number;
  lon: number;
  speedKmh: number;
  accuracy: number;
  source: string;
  ageSeconds: number;
  stale: boolean;
};

export async function getLiveLocationByRoute(
  routeId: number
): Promise<LiveLocationResponse | null> {
  const res = await apiRequest<LiveLocationResponse | undefined>(
    `/api/v1/locations/live?routeId=${routeId}`,
    { auth: true }
  );
  return res ?? null;
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const parts = timeStr.split(":");
  if (parts.length < 2) return timeStr;
  const hour24 = Number(parts[0]);
  const minute = parts[1];
  if (Number.isNaN(hour24)) return timeStr;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}