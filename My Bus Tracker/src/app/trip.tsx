import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  setLocationListener,
  startBackgroundTracking,
  stopBackgroundTracking,
} from "@/api/locationTask";
import { fetchRouteStops, type RouteStop } from "@/api/routes";
import { getActiveTrip } from "@/api/trips";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";

function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatTimeShort(raw: string): string {
  if (!raw) return "--:--";
  const parts = raw.split(":");
  if (parts.length < 2) return raw;
  const h = Number(parts[0]);
  const m = parts[1];
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export default function TripRunningScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const params = useLocalSearchParams<{
    tripId: string;
    routeId: string;
    name: string;
    busNumber: string;
    tripType: "MORNING" | "EVENING";
    startedAt: string;
  }>();

  const tripId = Number(params.tripId);
  const routeId = Number(params.routeId);
  const isEvening = params.tripType === "EVENING";

  const [stops, setStops] = useState<RouteStop[]>([]);
  const [loadingStops, setLoadingStops] = useState(true);
  const [currentStopIdx, setCurrentStopIdx] = useState(0);
  const [atStop, setAtStop] = useState(false);
  const [gpsOk, setGpsOk] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  const autoEndedHandled = useRef(false);

  useEffect(() => {
    fetchRouteStops(routeId, isEvening)
      .then(setStops)
      .catch(() => setStops([]))
      .finally(() => setLoadingStops(false));
  }, [routeId, isEvening]);

  useEffect(() => {
    const startMs = params.startedAt
      ? new Date(params.startedAt).getTime()
      : Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [params.startedAt]);

  useEffect(() => {
    let active = true;

    setLocationListener(({ latitude, longitude, ok }) => {
      if (!active) return;
      setGpsOk(ok);
      if (stops.length === 0) return;

      let closestIdx = currentStopIdx;
      let closestDist = Infinity;
      stops.forEach((s, idx) => {
        const d = distanceMeters(latitude, longitude, s.latitude, s.longitude);
        if (d < closestDist) {
          closestDist = d;
          closestIdx = idx;
        }
      });

      if (closestDist <= 120) {
        setAtStop(true);
        setCurrentStopIdx(closestIdx);
      } else {
        setAtStop(false);
        if (closestIdx > currentStopIdx) {
          setCurrentStopIdx(closestIdx);
        }
      }
    });

    startBackgroundTracking(
      tripId,
      t("appName"),
      `${params.name} • ${t("sharingLocation")}`
    ).catch(() => setGpsOk(false));

    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      .then(() => {
        if (!active) return;
        setGpsOk(true);
      })
      .catch(() => {});

    return () => {
      active = false;
      setLocationListener(null);
    };
  }, [tripId, params.name, stops.length]);

  useFocusEffect(
    useCallback(() => {
      const poll = setInterval(async () => {
        if (autoEndedHandled.current) return;
        try {
          const active = await getActiveTrip(routeId);
          if (!active || active.id !== tripId) {
            autoEndedHandled.current = true;
            await stopBackgroundTracking();
            router.replace({
              pathname: "/error",
              params: { type: "auto-ended" },
            });
          }
        } catch {
          // ignore transient network check
        }
      }, 30000);

      return () => clearInterval(poll);
    }, [routeId, tripId, router])
  );

  const elapsedFormatted = useMemo(() => {
    const h = String(Math.floor(elapsedSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
    const s = String(elapsedSec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [elapsedSec]);

  const handleEndTrip = () => {
    router.push({
      pathname: "/end-trip",
      params: {
        tripId: String(tripId),
        name: params.name,
        busNumber: params.busNumber,
        duration: elapsedFormatted,
      },
    });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.routeTitle} numberOfLines={1}>
            {params.name}
          </Text>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>{t("liveBadge")}</Text>
          </View>
        </View>

        <Text style={styles.headerMeta}>
          {t("busNoLabel")} : {params.busNumber} •{" "}
          {isEvening ? t("eveningTrip") : t("morningTrip")} • {elapsedFormatted}
        </Text>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetInner}>
          <View style={styles.timelineBox}>
            <View style={styles.tableHeader}>
              <Text style={[styles.colHeader, styles.timeCol]}>
                {t("colTime")}
              </Text>
              <Text style={[styles.colHeader, styles.stopCol]}>
                {t("colStops")}
              </Text>
              <Text style={[styles.colHeader, styles.statusCol]}>
                {t("colStatus")}
              </Text>
            </View>

            {loadingStops ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={colors.brand} />
              </View>
            ) : (
              <FlatList
                data={stops}
                keyExtractor={(item) => String(item.stopId)}
                showsVerticalScrollIndicator={false}
                renderItem={({ item, index }) => {
                  const isPassed = index < currentStopIdx;
                  const isCurrent = index === currentStopIdx;
                  const timeStr = formatTimeShort(
                    isEvening ? item.eveningTime : item.morningTime
                  );

                  return (
                    <View
                      style={[
                        styles.stopRow,
                        isCurrent && styles.stopRowActive,
                      ]}
                    >
                      <Text style={styles.timeText}>{timeStr}</Text>

                      <View style={styles.trackCol}>
                        <View
                          style={[
                            styles.trackLineTop,
                            index === 0 && styles.trackHidden,
                            (isPassed || isCurrent) && styles.trackLinePassed,
                          ]}
                        />
                        {isCurrent ? (
                          <View style={styles.busCircle}>
                            <MaterialCommunityIcons
                              name="bus"
                              size={18}
                              color={colors.textPrimary}
                            />
                          </View>
                        ) : (
                          <View
                            style={[
                              styles.stopDot,
                              isPassed && styles.stopDotPassed,
                            ]}
                          />
                        )}
                        <View
                          style={[
                            styles.trackLineBottom,
                            index === stops.length - 1 && styles.trackHidden,
                            isPassed && styles.trackLinePassed,
                          ]}
                        />
                      </View>

                      <Text
                        style={[
                          styles.stopName,
                          isCurrent && styles.stopNameActive,
                          isPassed && styles.stopNamePassed,
                        ]}
                        numberOfLines={2}
                      >
                        {item.stopName}
                      </Text>

                      <Text
                        style={[
                          styles.statusText,
                          isPassed && styles.statusPassed,
                          isCurrent && styles.statusCurrent,
                        ]}
                      >
                        {isPassed
                          ? t("statusPassed")
                          : isCurrent
                            ? atStop
                              ? t("statusAtStop")
                              : t("statusNext")
                            : ""}
                      </Text>
                    </View>
                  );
                }}
              />
            )}
          </View>

          <View style={styles.bottomArea}>
            <View style={styles.gpsRow}>
              <View
                style={[
                  styles.gpsDot,
                  gpsOk ? styles.gpsDotOk : styles.gpsDotWarn,
                ]}
              />
              <Text style={styles.gpsText}>
                {gpsOk ? t("sharingLocation") : t("retryingLocation")}
              </Text>
            </View>

            <Pressable
              onPress={handleEndTrip}
              style={({ pressed }) => [
                styles.endButton,
                pressed && styles.endButtonPressed,
              ]}
            >
              <Text style={styles.endButtonText}>{t("endTrip")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
  },
  header: {
    paddingTop: 46,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
  },
  headerTopRow: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  routeTitle: {
    ...typography.title,
    color: colors.textPrimary,
    flex: 1,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.success,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 5,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  liveText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerMeta: {
    width: "100%",
    maxWidth: 420,
    fontSize: 15,
    fontWeight: "600",
    color: colors.textPrimary,
    marginTop: 4,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    alignItems: "center",
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    gap: spacing.md,
  },
  timelineBox: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.textPrimary,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  colHeader: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  timeCol: {
    width: 72,
  },
  stopCol: {
    flex: 1,
    paddingLeft: 32,
  },
  statusCol: {
    width: 68,
    textAlign: "right",
  },
  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 68,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stopRowActive: {
    backgroundColor: "#FFFBEB",
  },
  timeText: {
    width: 72,
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  trackCol: {
    width: 34,
    alignItems: "center",
    alignSelf: "stretch",
    justifyContent: "center",
  },
  trackLineTop: {
    flex: 1,
    width: 4,
    backgroundColor: colors.border,
  },
  trackLineBottom: {
    flex: 1,
    width: 4,
    backgroundColor: colors.border,
  },
  trackLinePassed: {
    backgroundColor: colors.success,
  },
  trackHidden: {
    backgroundColor: "transparent",
  },
  stopDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  stopDotPassed: {
    borderColor: colors.success,
    backgroundColor: colors.success,
  },
  busCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brand,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    justifyContent: "center",
    alignItems: "center",
  },
  stopName: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: colors.textPrimary,
    paddingHorizontal: 8,
  },
  stopNameActive: {
    fontWeight: "700",
  },
  stopNamePassed: {
    color: colors.textMuted,
  },
  statusText: {
    width: 68,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
  },
  statusPassed: {
    color: colors.success,
  },
  statusCurrent: {
    color: "#B45309",
  },
  bottomArea: {
    gap: spacing.sm,
  },
  gpsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  gpsDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  gpsDotOk: {
    backgroundColor: colors.success,
  },
  gpsDotWarn: {
    backgroundColor: colors.warning,
  },
  gpsText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  endButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: colors.error,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  endButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  endButtonText: {
    ...typography.button,
    color: "#FFFFFF",
  },
});