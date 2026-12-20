import { apiRequest } from "./client";

export type Bus = {
  id: number;
  busNumber: string;
  capacity?: number | null;
  active: boolean;
  collegeId?: number;
};

export type Driver = {
  id: number;
  name: string;
  loginId: string;
  email?: string | null;
  phone?: string | null;
  active: boolean;
};

export type Student = {
  id: number;
  name: string;
  regNo: string;
  email?: string | null;
  active: boolean;
  shareLocationAllowed?: boolean;
};

export type RouteItem = {
  id: number;
  name: string;
  busId: number;
  busNumber?: string;
  active: boolean;
  stopCount?: number;
};

export type RunScheduleItem = {
  id: number;
  routeId: number;
  routeName?: string;
  runDate: string;
  running: boolean;
  morningStart?: string | null;
  morningEnd?: string | null;
  eveningStart?: string | null;
  eveningEnd?: string | null;
  note?: string | null;
};

export type BusRequestItem = {
  id: number;
  studentId: number;
  studentName: string;
  regNo: string;
  routeId: number;
  routeName: string;
  tripType: "MORNING" | "EVENING";
  requestDate: string;
  createdAt: string;
};

export type AlertItem = {
  id: number;
  alertType: string;
  routeId?: number | null;
  tripId?: number | null;
  alertDate: string;
  tripType?: "MORNING" | "EVENING" | null;
  requestCount: number;
  resolved: boolean;
  createdAt: string;
};

export type ActiveTrip = {
  id: number;
  routeId: number;
  routeName?: string;
  busNumber?: string;
  driverName?: string;
  tripType: "MORNING" | "EVENING";
  status: string;
  startedAt: string;
  lastLat?: number | null;
  lastLon?: number | null;
};

export type TripHistoryItem = {
  id: number;
  routeId: number;
  routeName?: string;
  busNumber?: string;
  driverName?: string;
  tripType: "MORNING" | "EVENING";
  status: string;
  startedAt: string;
  endedAt?: string | null;
  endReason?: string | null;
};

export type AnnouncementItem = {
  id: number;
  titleEn: string;
  bodyEn: string;
  titleTa?: string | null;
  bodyTa?: string | null;
  routeId?: number | null;
  createdAt: string;
};

export type BugReportItem = {
  id: number;
  title?: string | null;
  description: string;
  category?: string | null;
  createdAt: string;
  reporterEmail?: string | null;
};

function asArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { content?: unknown }).content)) {
    return (data as { content: T[] }).content;
  }
  return [];
}

export const adminApi = {
  listBuses: async () => asArray<Bus>(await apiRequest("/api/v1/buses", { auth: true })),
  createBus: (busNumber: string, capacity?: number) =>
    apiRequest<Bus>("/api/v1/buses", {
      method: "POST",
      auth: true,
      body: { busNumber, capacity: capacity ?? 50 },
    }),
  setBusActive: (id: number, active: boolean) =>
    apiRequest<Bus>(`/api/v1/buses/${id}/active?active=${active}`, {
      method: "PATCH",
      auth: true,
    }),

  listDrivers: async () => asArray<Driver>(await apiRequest("/api/v1/drivers", { auth: true })),
  createDriver: (payload: { name: string; loginId: string; password: string; email?: string; phone?: string }) =>
    apiRequest<Driver>("/api/v1/drivers", {
      method: "POST",
      auth: true,
      body: payload,
    }),
  setDriverActive: (id: number, active: boolean) =>
    apiRequest<Driver>(`/api/v1/drivers/${id}/active?active=${active}`, {
      method: "PATCH",
      auth: true,
    }),
  resetDriverPassword: (id: number, newPassword: string) =>
    apiRequest<void>(`/api/v1/drivers/${id}/reset-password`, {
      method: "POST",
      auth: true,
      body: { newPassword },
    }),

  listStudents: async (search?: string) => {
    const q = search?.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
    return asArray<Student>(await apiRequest(`/api/v1/students${q}`, { auth: true }));
  },
  setStudentActive: (id: number, active: boolean) =>
    apiRequest<Student>(`/api/v1/students/${id}/active?active=${active}`, {
      method: "PATCH",
      auth: true,
    }),
  resetStudent: (id: number) =>
    apiRequest<void>(`/api/v1/students/${id}/reset`, {
      method: "POST",
      auth: true,
    }),

  listRoutes: async () => asArray<RouteItem>(await apiRequest("/api/v1/routes", { auth: true })),
  createRoute: (payload: { name: string; busId: number }) =>
    apiRequest<RouteItem>("/api/v1/routes", {
      method: "POST",
      auth: true,
      body: payload,
    }),

  listSchedules: async (date: string) =>
    asArray<RunScheduleItem>(await apiRequest(`/api/v1/schedules?date=${encodeURIComponent(date)}`, { auth: true })),
  saveSchedule: (payload: {
    routeId: number;
    runDate: string;
    running: boolean;
    morningStart?: string;
    morningEnd?: string;
    eveningStart?: string;
    eveningEnd?: string;
    note?: string;
  }) =>
    apiRequest<RunScheduleItem>("/api/v1/schedules", {
      method: "POST",
      auth: true,
      body: payload,
    }),

  listRequests: async (date?: string) => {
    const q = date ? `?date=${encodeURIComponent(date)}` : "";
    return asArray<BusRequestItem>(await apiRequest(`/api/v1/requests${q}`, { auth: true }));
  },
  listAlerts: async () => asArray<AlertItem>(await apiRequest("/api/v1/requests/alerts", { auth: true })),
  resolveAlert: (id: number) =>
    apiRequest<AlertItem>(`/api/v1/requests/alerts/${id}/resolve`, {
      method: "PATCH",
      auth: true,
    }),

  listActiveTrips: async () => asArray<ActiveTrip>(await apiRequest("/api/v1/trips/active", { auth: true })),
  listTripHistory: async () => asArray<TripHistoryItem>(await apiRequest("/api/v1/trips/history", { auth: true })),

  listAnnouncements: async () =>
    asArray<AnnouncementItem>(await apiRequest("/api/v1/announcements", { auth: true })),
  createAnnouncement: (payload: { titleEn: string; bodyEn: string; titleTa?: string; bodyTa?: string; routeId?: number | null }) =>
    apiRequest<AnnouncementItem>("/api/v1/announcements", {
      method: "POST",
      auth: true,
      body: payload,
    }),
  deleteAnnouncement: (id: number) =>
    apiRequest<void>(`/api/v1/announcements/${id}`, {
      method: "DELETE",
      auth: true,
    }),

  listBugReports: async () =>
    asArray<BugReportItem>(await apiRequest("/api/v1/bug-reports", { auth: true })),

  registerDeviceToken: (payload: { token: string; platform: "ANDROID" | "IOS" | "WEB"; appVersion?: string; language?: "en" | "ta" }) =>
    apiRequest<void>("/api/v1/admin/me/device-token", {
      method: "PUT",
      auth: true,
      body: payload,
    }),
  deleteDeviceToken: (token: string) =>
    apiRequest<void>("/api/v1/admin/me/device-token", {
      method: "DELETE",
      auth: true,
      body: { token },
    }),
};
