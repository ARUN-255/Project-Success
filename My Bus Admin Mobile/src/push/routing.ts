export type AdminPushRouteTarget = {
  pathname: "/(tabs)" | "/(tabs)/ops";
  params?: Record<string, string>;
};

export function resolveAdminNotificationRoute(
  data: Record<string, unknown> | null | undefined
): AdminPushRouteTarget {
  if (!data || typeof data !== "object") {
    return { pathname: "/(tabs)" };
  }

  const type = typeof data.type === "string" ? data.type : "";
  const routeId = data.routeId != null ? String(data.routeId) : undefined;
  const tripType = typeof data.tripType === "string" ? data.tripType : undefined;

  if (type === "admin_request") {
    const params: Record<string, string> = { tab: "requests" };
    if (routeId) params.routeId = routeId;
    if (tripType) params.tripType = tripType;
    return { pathname: "/(tabs)/ops", params };
  }

  if (type === "admin_not_running" || type === "not_running") {
    const params: Record<string, string> = { focus: "alerts" };
    if (routeId) params.routeId = routeId;
    if (tripType) params.tripType = tripType;
    return { pathname: "/(tabs)", params };
  }

  return { pathname: "/(tabs)" };
}
