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

export type DeviceTokenPayload = {
  token: string;
  platform: "ANDROID" | "IOS" | "WEB";
  appVersion?: string;
  language?: "en" | "ta";
};

export type NotificationPrefsResponse = {
  notifyStarted: boolean;
  notifyNear: boolean;
  notifyNotRunning: boolean;
  notifyAnnouncements?: boolean;
};

export type NotificationPrefsPatch = Partial<NotificationPrefsResponse>;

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

export function registerDeviceToken(payload: DeviceTokenPayload): Promise<void> {
  return apiRequest<void>("/api/v1/me/device-token", {
    method: "PUT",
    auth: true,
    body: payload,
  });
}

export function deleteDeviceToken(token: string): Promise<void> {
  return apiRequest<void>("/api/v1/me/device-token", {
    method: "DELETE",
    auth: true,
    body: { token },
  });
}

export function getNotificationPrefsApi(): Promise<NotificationPrefsResponse> {
  return apiRequest<NotificationPrefsResponse>("/api/v1/me/notification-prefs", {
    method: "GET",
    auth: true,
  });
}

export function updateNotificationPrefsApi(
  patch: NotificationPrefsPatch
): Promise<NotificationPrefsResponse> {
  return apiRequest<NotificationPrefsResponse>("/api/v1/me/notification-prefs", {
    method: "PATCH",
    auth: true,
    body: patch,
  });
}

export function logoutAllDevices(): Promise<void> {
  return apiRequest<void>("/api/v1/me/logout-all", {
    method: "POST",
    auth: true,
  });
}

export function sendTestPushApi(): Promise<void> {
  return apiRequest<void>("/api/v1/me/test-push", {
    method: "POST",
    auth: true,
  });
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

export function deleteMyAccountApi(payload: {
  googleIdToken?: string;
  otpCode?: string;
}): Promise<{ deleted: boolean; graceDays: number; deletedAt: string }> {
  return apiRequest("/api/v1/me/account", {
    method: "DELETE",
    auth: true,
    body: payload,
  });
}
