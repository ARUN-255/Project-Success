import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { adminApi, type ActiveTrip, type AlertItem, type BusRequestItem, type RouteItem } from "@/api/admin";
import { ApiError } from "@/api/client";
import { ScreenShell, StatusPill } from "@/components/ScreenShell";
import { colors, spacing } from "@/theme";

export default function DashboardScreen() {
  const [trips, setTrips] = useState<ActiveTrip[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [requests, setRequests] = useState<BusRequestItem[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const [activeTrips, openAlerts, todayReqs, allRoutes] = await Promise.all([
        adminApi.listActiveTrips(),
        adminApi.listAlerts(),
        adminApi.listRequests(),
        adminApi.listRoutes(),
      ]);
      setTrips(activeTrips);
      setAlerts(openAlerts);
      setRequests(todayReqs);
      setRoutes(allRoutes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(false);
    }, 0);
    const id = setInterval(() => {
      void load(false);
    }, 10000);
    return () => {
      clearTimeout(timer);
      clearInterval(id);
    };
  }, [load]);

  async function handleResolve(alertId: number) {
    setResolvingId(alertId);
    try {
      await adminApi.resolveAlert(alertId);
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not resolve alert.");
    } finally {
      setResolvingId(null);
    }
  }

  return (
    <ScreenShell
      title="Dashboard"
      subtitle="Live fleet status · auto-refreshes every 10s"
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      error={error}
    >
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{trips.length}</Text>
          <Text style={styles.kpiLabel}>Live Trips</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiValue, alerts.length > 0 && { color: colors.error }]}>
            {alerts.length}
          </Text>
          <Text style={styles.kpiLabel}>Open Alerts</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{requests.length}</Text>
          <Text style={styles.kpiLabel}>Requests Today</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{routes.length}</Text>
          <Text style={styles.kpiLabel}>Total Routes</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Unresolved Alerts</Text>
      {alerts.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No unresolved alerts right now.</Text>
        </View>
      ) : (
        alerts.map((alert) => (
          <View key={alert.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <StatusPill label={alert.alertType} tone="bad" />
              <Text style={styles.meta}>{alert.tripType ?? "—"}</Text>
            </View>
            <Text style={styles.cardTitle}>
              Route #{alert.routeId ?? "—"} · {alert.alertDate}
            </Text>
            <Text style={styles.meta}>Student requests: {alert.requestCount}</Text>
            <TouchableOpacity
              style={styles.actionBtn}
              disabled={resolvingId === alert.id}
              onPress={() => void handleResolve(alert.id)}
            >
              <Text style={styles.actionBtnText}>
                {resolvingId === alert.id ? "Resolving..." : "Resolve Alert"}
              </Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      <Text style={[styles.sectionTitle, { marginTop: spacing.lg }]}>Running Trips</Text>
      {trips.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No buses are currently running.</Text>
        </View>
      ) : (
        trips.map((trip) => (
          <View key={trip.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {trip.routeName ?? `Route #${trip.routeId}`}
              </Text>
              <StatusPill label={trip.status} tone="ok" />
            </View>
            <Text style={styles.meta}>
              {trip.busNumber ? `Bus ${trip.busNumber} · ` : ""}
              {trip.tripType}
              {trip.driverName ? ` · ${trip.driverName}` : ""}
            </Text>
            {trip.lastLat != null && trip.lastLon != null ? (
              <Text style={styles.coords}>
                GPS: {trip.lastLat.toFixed(4)}, {trip.lastLon.toFixed(4)}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  kpiCard: {
    width: "48%",
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  kpiValue: { color: colors.deepNavy, fontSize: 28, fontWeight: "800" },
  kpiLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "700", marginTop: 2 },
  sectionTitle: {
    color: colors.deepNavy,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  cardTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: "700", marginTop: 4 },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  coords: { color: colors.electricBlue, fontSize: 12, fontWeight: "600", marginTop: 4 },
  actionBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.deepNavy,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
  },
  actionBtnText: { color: colors.white, fontSize: 13, fontWeight: "700" },
});
