import { apiRequest } from "./client";

export type StudentMeResponse = {
  id: number;
  collegeId: number;
  regNo: string;
  name: string;
  address: string | null;
  department: string | null;
  year: number;
  collegeEmail: string | null;
  shareLocationAllowed: boolean;
  active: boolean;
};

export type StudentPingPayload = {
  routeId: number;
  latitude: number;
  longitude: number;
  speedMps?: number | null;
  accuracy?: number | null;
  clientTimeMs?: number;
};

export function setMyShareLocation(
  allowed: boolean
): Promise<StudentMeResponse> {
  return apiRequest<StudentMeResponse>(
    `/api/v1/me/share-location?allowed=${allowed}`,
    { method: "PATCH", auth: true }
  );
}

export function sendStudentPing(payload: StudentPingPayload): Promise<void> {
  return apiRequest<void>("/api/v1/locations/student-ping", {
    method: "POST",
    auth: true,
    body: payload,
  });
}
