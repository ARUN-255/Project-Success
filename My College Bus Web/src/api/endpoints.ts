import { apiRequest } from "./client";

export type TripType = "MORNING" | "EVENING";

export type College = {
  id: number;
  name: string;
  emailDomain: string;
};

export type StudentLookupResponse = {
  lookupToken: string;
  studentId: number;
  regNo: string;
  name: string;
  address: string | null;
  emailDomain: string;
};

export type StudentLoginResponse = {
  token: string;
  studentId: number;
  name: string;
  email: string;
};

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
  tripType: TripType;
  routeId: number;
  stopId: number;
};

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

export type LiveLocationResponse = {
  lat: number;
  lon: number;
  speedKmh: number;
  accuracy: number;
  source: string;
  ageSeconds: number;
  stale: boolean;
};

export type ScheduleResponse = {
  id: number;
  routeId: number;
  runDate: string;
  morningStart: string | null;
  morningEnd: string | null;
  eveningStart: string | null;
  eveningEnd: string | null;
  running: boolean;
  note?: string | null;
};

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

type PresignedUploadResponse = {
  uploadUrl: string;
  publicUrl: string;
  key: string;
};

export function getColleges(): Promise<College[]> {
  return apiRequest<College[]>("/api/v1/colleges");
}

export function studentLookup(
  collegeId: number,
  regNo: string,
  dob: string
): Promise<StudentLookupResponse> {
  return apiRequest<StudentLookupResponse>("/api/v1/auth/student/lookup", {
    method: "POST",
    body: { collegeId, regNo, dob },
  });
}

export function sendStudentOtp(lookupToken: string, email: string): Promise<void> {
  return apiRequest<void>("/api/v1/auth/student/send-otp", {
    method: "POST",
    body: { lookupToken, email },
  });
}

export function verifyStudentOtp(
  lookupToken: string,
  email: string,
  code: string
): Promise<StudentLoginResponse> {
  return apiRequest<StudentLoginResponse>("/api/v1/auth/student/verify-otp", {
    method: "POST",
    body: { lookupToken, email, code },
  });
}

export function studentGoogleLogin(
  lookupToken: string,
  idToken: string
): Promise<StudentLoginResponse> {
  return apiRequest<StudentLoginResponse>("/api/v1/auth/student/google", {
    method: "POST",
    body: { lookupToken, idToken },
  });
}

export function getRoutes(): Promise<RouteItem[]> {
  return apiRequest<RouteItem[]>("/api/v1/routes", { auth: true });
}

export function getRouteStops(
  routeId: number,
  trip: TripType = "MORNING"
): Promise<RouteStop[]> {
  return apiRequest<RouteStop[]>(
    `/api/v1/routes/${routeId}/stops?trip=${trip}`,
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
  tripType: TripType
): Promise<void> {
  return apiRequest<void>("/api/v1/me/route-pref", {
    method: "PUT",
    body: { routeId, stopId, tripType },
    auth: true,
  });
}

export async function getActiveTrip(
  routeId: number
): Promise<ActiveTripResponse | null> {
  const res = await apiRequest<ActiveTripResponse | undefined>(
    `/api/v1/trips/active?routeId=${routeId}`,
    { auth: true }
  );
  return res ?? null;
}

export async function getLiveLocationByRoute(
  routeId: number
): Promise<LiveLocationResponse | null> {
  const res = await apiRequest<LiveLocationResponse | undefined>(
    `/api/v1/locations/live?routeId=${routeId}`,
    { auth: true }
  );
  return res ?? null;
}

export function getSchedules(
  routeId: number,
  start: string,
  end: string
): Promise<ScheduleResponse[]> {
  return apiRequest<ScheduleResponse[]>(
    `/api/v1/schedules?routeId=${routeId}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
    { auth: true }
  );
}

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

export function logoutAllDevices(): Promise<void> {
  return apiRequest<void>("/api/v1/me/logout-all", {
    method: "POST",
    auth: true,
  });
}

export async function uploadBugScreenshot(file: File): Promise<string> {
  const contentType =
    file.type === "image/png" ||
    file.type === "image/jpeg" ||
    file.type === "image/webp"
      ? file.type
      : "image/jpeg";

  const presign = await apiRequest<PresignedUploadResponse>(
    "/api/v1/uploads/bug-screenshot",
    {
      method: "POST",
      auth: true,
      body: { contentType, sizeBytes: file.size },
    }
  );

  const putResp = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });

  if (!putResp.ok) {
    throw new Error("Screenshot upload failed");
  }
  return presign.publicUrl;
}

export function submitBugReport(
  description: string,
  screenshotUrl?: string | null
): Promise<void> {
  return apiRequest<void>("/api/v1/bug-reports", {
    method: "POST",
    auth: true,
    body: {
      appName: "My College Bus Web",
      appVersion: "1.0.0",
      deviceInfo:
        typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 120) : "web",
      description,
      screenshotUrl: screenshotUrl ?? null,
    },
  });
}

export type AuthConfig = {
  googleEnabled: boolean;
  otpEnabled: boolean;
};

export function getAuthConfig(): Promise<AuthConfig> {
  return apiRequest<AuthConfig>("/api/v1/auth/config");
}

export type AnnouncementItem = {
  id: number;
  routeId: number | null;
  routeName: string | null;
  title: string;
  body: string;
  severity: "INFO" | "WARNING";
  createdAt: string;
  expiresAt: string;
};

export function getMyAnnouncements(lang: "en" | "ta"): Promise<AnnouncementItem[]> {
  return apiRequest<AnnouncementItem[]>(`/api/v1/me/announcements?lang=${lang}`, {
    method: "GET",
    auth: true,
  });
}

export type DeleteAccountResponse = {
  deleted: boolean;
  graceDays: number;
  deletedAt: string;
};

export function deleteMyAccount(payload: {
  googleIdToken?: string;
  otpCode?: string;
}): Promise<DeleteAccountResponse> {
  return apiRequest<DeleteAccountResponse>("/api/v1/me/account", {
    method: "DELETE",
    auth: true,
    body: payload,
  });
}
