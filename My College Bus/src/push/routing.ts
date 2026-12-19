export type PushRouteTarget = {
  pathname: "/track" | "/schedule" | "/announcements" | "/home";
  params?: Record<string, string>;
};

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function asPositiveIntString(value: unknown): string | undefined {
  const s = asNonEmptyString(value);
  if (!s) return undefined;
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? String(n) : undefined;
}

function asTripType(value: unknown): "MORNING" | "EVENING" | undefined {
  if (value === "MORNING" || value === "EVENING") {
    return value;
  }
  return undefined;
}

/**
 * Maps FCM notification `data` payload to an Expo Router destination.
 * - `started` / `near`: live map (`/track`) for that route and optional tripType
 *   (falls back to `/home` if `routeId` is missing or invalid).
 * - `not_running`: schedule screen (`/schedule`) with optional route/trip/date context.
 * - unknown or malformed payload: `/home`.
 */
export function resolveNotificationRoute(
  data: Record<string, unknown> | null | undefined
): PushRouteTarget {
  if (!data || typeof data !== "object") {
    return { pathname: "/home" };
  }

  const type = asNonEmptyString(data.type);
  const routeId = asPositiveIntString(data.routeId);
  const tripType = asTripType(data.tripType);
  const stopId = asPositiveIntString(data.stopId);
  const alertDate = asNonEmptyString(data.alertDate);

  if (type === "started" || type === "near") {
    if (!routeId) {
      return { pathname: "/home" };
    }
    const params: Record<string, string> = { routeId };
    if (tripType) params.trip = tripType;
    if (type === "near" && stopId) params.stopId = stopId;
    return { pathname: "/track", params };
  }

  if (type === "not_running") {
    const params: Record<string, string> = {};
    if (routeId) params.routeId = routeId;
    if (tripType) params.trip = tripType;
    if (alertDate) params.alertDate = alertDate;
    return Object.keys(params).length > 0
      ? { pathname: "/schedule", params }
      : { pathname: "/schedule" };
  }

  if (type === "announcement") {
    const announcementId = asPositiveIntString(data.announcementId);
    return announcementId
      ? { pathname: "/announcements", params: { announcementId } }
      : { pathname: "/announcements" };
  }

  return { pathname: "/home" };
}
