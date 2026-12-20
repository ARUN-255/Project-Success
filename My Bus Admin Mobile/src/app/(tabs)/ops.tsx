import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  adminApi,
  type AlertItem,
  type BusRequestItem,
  type RunScheduleItem,
} from "@/api/admin";
import { ApiError } from "@/api/client";
import { ScreenShell, SegmentedTabs, StatusPill } from "@/components/ScreenShell";
import { colors, spacing } from "@/theme";

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function OpsScreen() {
  const [tab, setTab] = useState<"requests" | "dates">("requests");
  const [dateStr, setDateStr] = useState(() => formatDate(new Date()));
  const [requests, setRequests] = useState<BusRequestItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [schedules, setSchedules] = useState<RunScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false, targetDate = dateStr) => {
    if (isRefresh) setRefreshing(true);
    setError(null);
    try {
      const [reqList, alertList, schedList] = await Promise.all([
        adminApi.listRequests(targetDate),
        adminApi.listAlerts(),
        adminApi.listSchedules(targetDate),
      ]);
      setRequests(reqList);
      setAlerts(alertList);
      setSchedules(schedList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load operations.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dateStr]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(false, dateStr);
    }, 0);
    return () => clearTimeout(timer);
  }, [dateStr, load]);

  function shiftDate(days: number) {
    const next = new Date(`${dateStr}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + days);
    setDateStr(formatDate(next));
  }

  async function handleResolve(id: number) {
    try {
      await adminApi.resolveAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not resolve alert.");
    }
  }

  async function handleToggleSchedule(item: RunScheduleItem) {
    try {
      const updated = await adminApi.saveSchedule({
        routeId: item.routeId,
        runDate: item.runDate,
        running: !item.running,
        morningStart: item.morningStart ?? undefined,
        morningEnd: item.morningEnd ?? undefined,
        eveningStart: item.eveningStart ?? undefined,
        eveningEnd: item.eveningEnd ?? undefined,
        note: item.note ?? undefined,
      });
      setSchedules((prev) => prev.map((s) => (s.id === item.id ? updated : s)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update schedule.");
    }
  }

  return (
    <ScreenShell
      title="Operations"
      subtitle={`Viewing ${dateStr}`}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void load(true, dateStr)}
      error={error}
    >
      <View style={styles.dateBar}>
        <TouchableOpacity style={styles.dateBtn} onPress={() => shiftDate(-1)}>
          <Text style={styles.dateBtnText}>‹ Prev</Text>
        </TouchableOpacity>
        <Text style={styles.dateLabel}>{dateStr}</Text>
        <TouchableOpacity style={styles.dateBtn} onPress={() => shiftDate(1)}>
          <Text style={styles.dateBtnText}>Next ›</Text>
        </TouchableOpacity>
      </View>

      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { key: "requests", label: `Requests (${requests.length})` },
          { key: "dates", label: `Run Dates (${schedules.length})` },
        ]}
      />

      {tab === "requests" ? (
        <>
          {alerts.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Open Alerts</Text>
              {alerts.map((a) => (
                <View key={a.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <StatusPill label={a.alertType} tone="bad" />
                    <Text style={styles.meta}>{a.requestCount} reqs</Text>
                  </View>
                  <Text style={styles.cardTitle}>
                    Route #{a.routeId ?? "—"} · {a.tripType ?? "—"}
                  </Text>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => void handleResolve(a.id)}
                  >
                    <Text style={styles.actionBtnText}>Resolve</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </>
          ) : null}

          <Text style={styles.sectionTitle}>Student Requests</Text>
          {requests.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.meta}>No student requests for {dateStr}.</Text>
            </View>
          ) : (
            requests.map((req) => (
              <View key={req.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{req.studentName}</Text>
                  <StatusPill label={req.tripType} tone="warn" />
                </View>
                <Text style={styles.meta}>
                  {req.regNo} · {req.routeName}
                </Text>
              </View>
            ))
          )}
        </>
      ) : schedules.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.meta}>No schedules configured for {dateStr}.</Text>
        </View>
      ) : (
        schedules.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {item.routeName ?? `Route #${item.routeId}`}
              </Text>
              <StatusPill
                label={item.running ? "Running" : "Off"}
                tone={item.running ? "ok" : "neutral"}
              />
            </View>
            <Text style={styles.meta}>
              AM: {item.morningStart ?? "—"}–{item.morningEnd ?? "—"} · PM:{" "}
              {item.eveningStart ?? "—"}–{item.eveningEnd ?? "—"}
            </Text>
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => void handleToggleSchedule(item)}
            >
              <Text style={styles.outlineBtnText}>
                {item.running ? "Mark Not Running" : "Mark Running"}
              </Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  dateBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  dateBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  dateBtnText: { color: colors.electricBlue, fontWeight: "700", fontSize: 13 },
  dateLabel: { color: colors.deepNavy, fontWeight: "800", fontSize: 15 },
  sectionTitle: {
    color: colors.deepNavy,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: "700", marginTop: 2 },
  meta: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  actionBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.deepNavy,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  actionBtnText: { color: colors.white, fontSize: 13, fontWeight: "700" },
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
