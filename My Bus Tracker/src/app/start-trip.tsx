import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_BASE_URL, ApiError, getDeviceId } from "@/api/client";
import {
  fetchRouteStops,
  saveLastRouteId,
  type RouteStop,
} from "@/api/routes";
import { startTrip } from "@/api/trips";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

function formatTime12h(raw?: string): string {
  if (!raw) return "";
  const [hStr, mStr] = raw.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return raw.slice(0, 5);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export default function StartTripScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const params = useLocalSearchParams<{
    routeId: string;
    name: string;
    busNumber: string;
    busType: string;
    registrationNumber: string;
    photoUrl?: string;
  }>();

  const routeId = Number(params.routeId);
  const isEvening = new Date().getHours() >= 12;

  const [gpsOn, setGpsOn] = useState(false);
  const [internetOn, setInternetOn] = useState(false);
  const [locPermOk, setLocPermOk] = useState(false);
  const [checking, setChecking] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [loadingStops, setLoadingStops] = useState(true);

  const runChecks = useCallback(async () => {
    setChecking(true);
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      const bg = await Location.getBackgroundPermissionsAsync();
      setLocPermOk(fg.status === "granted" && bg.status === "granted");
      const services = await Location.hasServicesEnabledAsync();
      setGpsOn(services);
    } catch {
      setLocPermOk(false);
      setGpsOn(false);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/colleges`, { method: "GET" });
      setInternetOn(res.ok);
    } catch {
      setInternetOn(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runChecks();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void runChecks();
    });
    return () => sub.remove();
  }, [runChecks]);

  useEffect(() => {
    if (!routeId || Number.isNaN(routeId)) return;
    let cancelled = false;
    setLoadingStops(true);
    fetchRouteStops(routeId, isEvening)
      .then((list) => {
        if (!cancelled) setStops(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setStops([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingStops(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId, isEvening]);

  const mapStartError = (err: unknown): string => {
    if (err instanceof ApiError) {
      if (err.status === 0) return t("noNetwork");
      if (err.status === 409) {
        const msg = (err.message || "").toLowerCase();
        if (msg.includes("other device")) return t("activeOnOtherDevice");
        if (msg.includes("already")) return t("tripAlreadyRunning");
      }
      if (err.status === 403) return t("accountDisabled");
      if (err.status === 400) {
        const msg = (err.message || "").toLowerCase();
        if (msg.includes("not scheduled")) return t("notScheduledToday");
        if (msg.includes("outside")) return t("outsideSchedule");
      }
      if (err.message) return err.message;
    }
    return t("genericError");
  };

  const handleStartTrip = async () => {
    setError(null);
    if (!gpsOn && Platform.OS === "android") {
      try {
        await Location.enableNetworkProviderAsync();
      } catch {
        // user declined
      }
      await runChecks();
      return;
    }
    if (!locPermOk) {
      await Linking.openSettings();
      return;
    }
    if (!internetOn) {
      setError(t("noNetwork"));
      return;
    }

    setStarting(true);
    try {
      const deviceId = await getDeviceId();
      const trip = await startTrip(routeId, deviceId);
      await saveLastRouteId(routeId);
      router.replace({
        pathname: "/trip",
        params: {
          tripId: String(trip.id),
          routeId: String(routeId),
          name: params.name,
          busNumber: params.busNumber,
          tripType: trip.tripType,
          startedAt: trip.startedAt,
        },
      });
    } catch (err) {
      setError(mapStartError(err));
    } finally {
      setStarting(false);
    }
  };

  const firstStop = stops[0];
  const secondStop = stops.length > 2 ? stops[1] : null;
  const lastStop = stops.length > 1 ? stops[stops.length - 1] : null;
  const hiddenCount = Math.max(0, stops.length - 3);
  const startTimeLabel = firstStop
    ? formatTime12h(isEvening ? firstStop.eveningTime : firstStop.morningTime)
    : "";

  const allReady = gpsOn && internetOn && locPermOk;

  const CheckRow = ({
    label,
    ok,
    okText,
    failText,
    onPress,
  }: {
    label: string;
    ok: boolean;
    okText: string;
    failText: string;
    onPress?: () => void;
  }) => (
    <Pressable onPress={onPress} disabled={ok || !onPress} style={styles.checkRow}>
      <Text style={[styles.checkLabel, { fontFamily: bodyFont }]}>{label}</Text>
      <View style={[styles.pill, ok ? styles.pillOk : styles.pillWarn]}>
        <Ionicons
          name={ok ? "checkmark-circle-outline" : "alert-circle-outline"}
          size={15}
          color={ok ? "#15803D" : "#B45309"}
        />
        <Text style={[styles.pillText, { color: ok ? "#15803D" : "#B45309" }]}>
          {checking ? "..." : ok ? okText : failText}
        </Text>
      </View>
    </Pressable>
  );

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={22} color="#1F1F3D" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerMeta} numberOfLines={1}>
              Route {params.busNumber}
              {startTimeLabel ? ` • ${startTimeLabel}` : ""}
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {params.name}
            </Text>
          </View>
        </View>
      </SafeAreaView>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.checkCard}>
            <Text style={[styles.cardHeading, { fontFamily: bodyFont }]}>
              Ready to drive check
            </Text>
            <CheckRow
              label="GPS on"
              ok={gpsOn}
              okText="On"
              failText="Turn on"
              onPress={handleStartTrip}
            />
            <CheckRow
              label="Internet on"
              ok={internetOn}
              okText="Connected"
              failText="Offline"
              onPress={runChecks}
            />
            <CheckRow
              label="Location permission allowed"
              ok={locPermOk}
              okText="Allowed"
              failText="Allow"
              onPress={() => Linking.openSettings()}
            />
          </View>

          <View style={styles.stopsSection}>
            <View style={styles.stopsHeader}>
              <Text style={[styles.cardHeading, { fontFamily: bodyFont }]}>
                Route stops
              </Text>
              <Text style={[styles.stopsCount, { fontFamily: bodyFont }]}>
                {stops.length} {stops.length === 1 ? "stop" : "stops"}
              </Text>
            </View>

            {loadingStops ? (
              <ActivityIndicator
                size="small"
                color={colors.sunriseStart}
                style={{ marginVertical: 20 }}
              />
            ) : stops.length === 0 ? (
              <Text style={[styles.emptyStops, { fontFamily: bodyFont }]}>
                No stops configured for this trip.
              </Text>
            ) : (
              <View style={styles.timeline}>
                {firstStop ? (
                  <View style={styles.stopRow}>
                    <View style={styles.dotCol}>
                      <View style={[styles.dot, styles.dotStart]} />
                      {secondStop || lastStop ? <View style={styles.line} /> : null}
                    </View>
                    <View style={styles.stopTextCol}>
                      <Text style={styles.stopName}>{firstStop.stopName}</Text>
                      <Text style={styles.stopMeta}>
                        {formatTime12h(
                          isEvening ? firstStop.eveningTime : firstStop.morningTime
                        )}{" "}
                        • Start
                      </Text>
                    </View>
                  </View>
                ) : null}

                {secondStop ? (
                  <View style={styles.stopRow}>
                    <View style={styles.dotCol}>
                      <View style={[styles.dot, styles.dotMid]} />
                      <View style={styles.line} />
                    </View>
                    <View style={styles.stopTextCol}>
                      <Text style={styles.stopName}>{secondStop.stopName}</Text>
                      <Text style={styles.stopMeta}>
                        {formatTime12h(
                          isEvening ? secondStop.eveningTime : secondStop.morningTime
                        )}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {hiddenCount > 0 ? (
                  <View style={styles.stopRow}>
                    <View style={styles.dotCol}>
                      <View style={[styles.dot, styles.dotMid]} />
                      <View style={styles.line} />
                    </View>
                    <View style={styles.stopTextCol}>
                      <Text style={[styles.stopMeta, { fontWeight: "600" }]}>
                        + {hiddenCount} more {hiddenCount === 1 ? "stop" : "stops"}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {lastStop ? (
                  <View style={styles.stopRow}>
                    <View style={styles.dotCol}>
                      <View style={[styles.dot, styles.dotEnd]} />
                    </View>
                    <View style={styles.stopTextCol}>
                      <Text style={styles.stopName}>{lastStop.stopName}</Text>
                      <Text style={styles.stopMeta}>
                        {formatTime12h(
                          isEvening ? lastStop.eveningTime : lastStop.morningTime
                        )}{" "}
                        • Final stop
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            )}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                {error}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <SafeAreaView edges={["bottom"]} style={styles.footer}>
          <Pressable
            onPress={handleStartTrip}
            disabled={starting}
            style={({ pressed }) => [
              styles.startBtn,
              !allReady && styles.startBtnMuted,
              pressed && { opacity: 0.9 },
            ]}
          >
            {starting ? (
              <ActivityIndicator color="#1F1F3D" />
            ) : (
              <>
                <Ionicons name="play-outline" size={20} color="#1F1F3D" />
                <Text style={styles.startBtnText}>
                  {allReady ? "Start trip" : "Fix checks to start"}
                </Text>
              </>
            )}
          </Pressable>
        </SafeAreaView>
      </View>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  headerMeta: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1F1F3D",
    opacity: 0.85,
  },
  headerTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 22,
    color: "#1F1F3D",
  },
  sheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: "hidden",
  },
  sheetContent: {
    padding: 20,
    gap: 20,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  checkCard: {
    backgroundColor: "#FFF7F2",
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  cardHeading: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1F1F3D",
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  checkLabel: {
    fontSize: 15,
    color: "#374151",
    flex: 1,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillOk: {
    backgroundColor: "#DCFCE7",
  },
  pillWarn: {
    backgroundColor: "#FEF3C7",
  },
  pillText: {
    fontSize: 13,
    fontWeight: "700",
  },
  stopsSection: {
    gap: 12,
  },
  stopsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stopsCount: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "600",
  },
  emptyStops: {
    fontSize: 14,
    color: "#6B7280",
  },
  timeline: {
    gap: 2,
  },
  stopRow: {
    flexDirection: "row",
    gap: 12,
    minHeight: 52,
  },
  dotCol: {
    width: 18,
    alignItems: "center",
    paddingTop: 5,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotStart: {
    backgroundColor: "#FF6B1A",
  },
  dotMid: {
    borderWidth: 2,
    borderColor: "#FF6B1A",
    backgroundColor: "#FFFFFF",
  },
  dotEnd: {
    backgroundColor: "#1F1F3D",
  },
  line: {
    flex: 1,
    width: 2,
    backgroundColor: "#E5E7EB",
    marginVertical: 3,
  },
  stopTextCol: {
    flex: 1,
    paddingBottom: 12,
  },
  stopName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1F1F3D",
  },
  stopMeta: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: "#FEE2E2",
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FFB020",
    borderRadius: 16,
    height: 54,
    ...shadows.soft,
  },
  startBtnMuted: {
    opacity: 0.75,
  },
  startBtnText: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1F1F3D",
  },
});
