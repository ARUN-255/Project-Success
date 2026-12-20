import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { adminApi, type Bus, type RouteItem } from "@/api/admin";
import { ApiError } from "@/api/client";
import { ScreenShell, SegmentedTabs, StatusPill } from "@/components/ScreenShell";
import { colors, spacing } from "@/theme";

export default function FleetScreen() {
  const [tab, setTab] = useState<"buses" | "routes">("buses");
  const [buses, setBuses] = useState<Bus[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newBusNumber, setNewBusNumber] = useState("");
  const [newRouteName, setNewRouteName] = useState("");
  const [newRouteBusId, setNewRouteBusId] = useState("");

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const [busList, routeList] = await Promise.all([
        adminApi.listBuses(),
        adminApi.listRoutes(),
      ]);
      setBuses(busList);
      setRoutes(routeList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load fleet.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleAddBus() {
    if (!newBusNumber.trim()) return;
    setError(null);
    try {
      const created = await adminApi.createBus(newBusNumber.trim());
      setBuses((prev) => [created, ...prev]);
      setNewBusNumber("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add bus.");
    }
  }

  async function handleToggleBus(bus: Bus) {
    setError(null);
    try {
      const updated = await adminApi.setBusActive(bus.id, !bus.active);
      setBuses((prev) => prev.map((b) => (b.id === bus.id ? updated : b)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update bus.");
    }
  }

  async function handleAddRoute() {
    const parsedBusId = Number(newRouteBusId);
    if (!newRouteName.trim() || !Number.isFinite(parsedBusId) || parsedBusId <= 0) {
      setError("Enter a route name and valid Bus ID.");
      return;
    }
    setError(null);
    try {
      const created = await adminApi.createRoute({
        name: newRouteName.trim(),
        busId: parsedBusId,
      });
      setRoutes((prev) => [created, ...prev]);
      setNewRouteName("");
      setNewRouteBusId("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add route.");
    }
  }

  return (
    <ScreenShell
      title="Fleet"
      subtitle={`${buses.length} buses · ${routes.length} routes`}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      error={error}
    >
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { key: "buses", label: "Buses" },
          { key: "routes", label: "Routes" },
        ]}
      />

      {tab === "buses" ? (
        <>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Add Bus</Text>
            <View style={styles.inlineRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newBusNumber}
                onChangeText={setNewBusNumber}
                placeholder="TN-01-AB-1234"
                placeholderTextColor={colors.textSecondary}
              />
              <TouchableOpacity style={styles.addBtn} onPress={() => void handleAddBus()}>
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {buses.map((bus) => (
            <View key={bus.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardTitle}>{bus.busNumber}</Text>
                  <Text style={styles.meta}>
                    ID #{bus.id} · Capacity {bus.capacity ?? "—"}
                  </Text>
                </View>
                <StatusPill label={bus.active ? "Active" : "Inactive"} tone={bus.active ? "ok" : "bad"} />
              </View>
              <TouchableOpacity
                style={styles.outlineBtn}
                onPress={() => void handleToggleBus(bus)}
              >
                <Text style={styles.outlineBtnText}>
                  {bus.active ? "Deactivate" : "Reactivate"}
                </Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      ) : (
        <>
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>Add Route</Text>
            <TextInput
              style={styles.input}
              value={newRouteName}
              onChangeText={setNewRouteName}
              placeholder="Route name"
              placeholderTextColor={colors.textSecondary}
            />
            <View style={[styles.inlineRow, { marginTop: spacing.sm }]}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newRouteBusId}
                onChangeText={setNewRouteBusId}
                keyboardType="numeric"
                placeholder="Bus ID"
                placeholderTextColor={colors.textSecondary}
              />
              <TouchableOpacity style={styles.addBtn} onPress={() => void handleAddRoute()}>
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {routes.map((route) => (
            <View key={route.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{route.name}</Text>
                <StatusPill label={route.active ? "Active" : "Inactive"} tone={route.active ? "ok" : "bad"} />
              </View>
              <Text style={styles.meta}>
                Bus {route.busNumber ?? `#${route.busId}`}
                {route.stopCount != null ? ` · ${route.stopCount} stops` : ""}
              </Text>
            </View>
          ))}
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  formTitle: { color: colors.deepNavy, fontSize: 14, fontWeight: "800", marginBottom: spacing.sm },
  inlineRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  input: {
    backgroundColor: colors.softGrey,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.textPrimary,
  },
  addBtn: {
    backgroundColor: colors.deepOrange,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  addBtnText: { color: colors.white, fontWeight: "800", fontSize: 13 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: "700" },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  outlineBtn: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  outlineBtnText: { color: colors.deepNavy, fontSize: 13, fontWeight: "700" },
});
