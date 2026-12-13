import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  API_BASE_URL,
  ApiError,
  getStoredDriver,
  type StoredDriver,
} from "@/api/client";
import { saveLastRouteId } from "@/api/routes";
import { startTrip } from "@/api/trips";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";

type ViewMode = "ready" | "verifying" | "verified";
type CheckStatus = "pending" | "checking" | "ok" | "fail";

export default function StartTripScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const params = useLocalSearchParams<{
    routeId: string;
    name: string;
    busNumber: string;
    busType: string;
    registrationNumber: string;
    photoUrl?: string;
  }>();

  const [driver, setDriver] = useState<StoredDriver | null>(null);
  const [mode, setMode] = useState<ViewMode>("ready");
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<CheckStatus[]>([
    "pending",
    "pending",
    "pending",
    "pending",
    "pending",
  ]);
  const [runTrigger, setRunTrigger] = useState(0);

  useEffect(() => {
    getStoredDriver().then(setDriver);
  }, []);

  const checkSingle = useCallback(async (index: number): Promise<boolean> => {
    try {
      if (index === 0) {
        const fg = await Location.getForegroundPermissionsAsync();
        const gpsOn = await Location.hasServicesEnabledAsync();
        return fg.status === "granted" && gpsOn;
      }
      if (index === 1) {
        const bg = await Location.getBackgroundPermissionsAsync();
        return bg.status === "granted";
      }
      if (index === 2) {
        if (Platform.OS === "android" && Platform.Version >= 33) {
          return await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
        }
        return true;
      }
      if (index === 3) {
        return true;
      }
      if (index === 4) {
        await fetch(`${API_BASE_URL}/api/v1/colleges`, { method: "GET" });
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }, []);

  const mapStartError = useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        if (err.status === 0) return t("noNetwork");
        if (err.status === 403) {
          if (err.message.toLowerCase().includes("another device")) {
            return t("activeOnOtherDevice");
          }
          return t("accountDisabled");
        }
        if (err.status === 409) {
          const msg = err.message.toLowerCase();
          if (msg.includes("not scheduled")) return t("notScheduledToday");
          if (msg.includes("outside")) return t("outsideSchedule");
          if (msg.includes("already")) return t("tripAlreadyRunning");
        }
      }
      return t("genericError");
    },
    [t]
  );

  useEffect(() => {
    if (mode !== "verifying") return;
    let cancelled = false;

    const runChecks = async () => {
      const next: CheckStatus[] = [
        "pending",
        "pending",
        "pending",
        "pending",
        "pending",
      ];
      setChecks([...next]);

      for (let i = 0; i < 5; i++) {
        if (cancelled) return;
        next[i] = "checking";
        setChecks([...next]);

        await new Promise((r) => setTimeout(r, 650));
        if (cancelled) return;

        const passed = await checkSingle(i);
        next[i] = passed ? "ok" : "fail";
        setChecks([...next]);
      }

      if (!cancelled && next.every((s) => s === "ok")) {
        setMode("verified");
      }
    };

    runChecks();
    return () => {
      cancelled = true;
    };
  }, [mode, runTrigger, checkSingle]);

  useEffect(() => {
    if (mode !== "verified") return;
    let cancelled = false;

    const launchTrip = async () => {
      try {
        const trip = await startTrip(Number(params.routeId));
        await saveLastRouteId(trip.routeId);
        setTimeout(() => {
          if (!cancelled) {
            router.replace({
              pathname: "/trip",
              params: {
                tripId: String(trip.id),
                routeId: String(trip.routeId),
                name: params.name,
                busNumber: params.busNumber,
                tripType: trip.tripType,
                startedAt: trip.startedAt,
              },
            });
          }
        }, 1200);
      } catch (err) {
        if (!cancelled) {
          setError(mapStartError(err));
          setMode("ready");
        }
      }
    };

    launchTrip();
    return () => {
      cancelled = true;
    };
  }, [mode, params.routeId, params.name, params.busNumber, router, mapStartError]);

  useEffect(() => {
    if (mode !== "verifying") return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && checks.some((c) => c === "fail")) {
        setRunTrigger((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, [mode, checks]);

  const handleFixItem = async (index: number) => {
    try {
      if (index === 0) {
        await Location.requestForegroundPermissionsAsync();
      } else if (index === 1) {
        const bg = await Location.requestBackgroundPermissionsAsync();
        if (bg.status !== "granted") await Linking.openSettings();
      } else if (index === 2) {
        if (Platform.OS === "android" && Platform.Version >= 33) {
          const res = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          if (res !== PermissionsAndroid.RESULTS.GRANTED) {
            await Linking.openSettings();
          }
        }
      } else if (index === 3) {
        await Linking.openSettings();
      }
    } catch {
      await Linking.openSettings();
    }
    setRunTrigger((n) => n + 1);
  };

  const headerTitle =
    mode === "ready"
      ? t("readyToStart")
      : mode === "verifying"
        ? t("verificationInProgress")
        : t("verified");

  const checkRows = [
    {
      label: t("permTurnOnLocation"),
      icon: (
        <Ionicons name="location-outline" size={26} color={colors.textPrimary} />
      ),
    },
    {
      label: t("permAllowAlways"),
      icon: (
        <MaterialCommunityIcons
          name="lock-outline"
          size={26}
          color={colors.textPrimary}
        />
      ),
    },
    {
      label: t("permAllowNotifications"),
      icon: (
        <Ionicons
          name="notifications-outline"
          size={26}
          color={colors.textPrimary}
        />
      ),
    },
    {
      label: t("permDontRestrict"),
      icon: (
        <MaterialCommunityIcons
          name="battery-outline"
          size={26}
          color={colors.textPrimary}
        />
      ),
    },
    {
      label: t("permKeepDataOn"),
      icon: (
        <MaterialCommunityIcons
          name="cellphone-wireless"
          size={26}
          color={colors.textPrimary}
        />
      ),
    },
  ];

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>{headerTitle}</Text>
      </View>

      <View style={styles.sheet}>
        {mode === "ready" ? (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.sheetInner}
            showsVerticalScrollIndicator={false}
          >
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.selectedCard}>
              <View style={styles.selectedBadge}>
                <Text style={styles.selectedText}>{t("selected")}</Text>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.success}
                />
              </View>

              <View style={styles.cardRow}>
                <Image
                  source={
                    params.photoUrl
                      ? { uri: params.photoUrl }
                      : require("../../assets/images/logo.png")
                  }
                  style={styles.busPhoto}
                  resizeMode="cover"
                />

                <View style={styles.routeInfo}>
                  <Text style={styles.routeName}>{params.name}</Text>
                  <Text style={styles.metaText}>
                    {t("busNoLabel")} : {params.busNumber}
                  </Text>
                  <Text style={styles.metaText}>
                    {t("busTypeLabel")} :{" "}
                    {params.busType === "AC" ? t("acLabel") : t("nonAcLabel")}
                  </Text>
                  <Text style={styles.metaText}>
                    {t("regNoLabel")} : {params.registrationNumber}
                  </Text>
                  <Text style={styles.metaText}>
                    {t("driverLabel")} : {driver?.name ?? "-"}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.buttonGroup}>
              <Pressable
                onPress={() => router.back()}
                style={({ pressed }) => [
                  styles.changeButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.whiteBtnText}>{t("changeRoute")}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setError(null);
                  setMode("verifying");
                }}
                style={({ pressed }) => [
                  styles.startButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.whiteBtnText}>
                  {t("startSharingLocation")}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        ) : mode === "verifying" ? (
          <View style={styles.sheetInner}>
            <View style={styles.verifyCard}>
              {checkRows.map((row, idx) => {
                const status = checks[idx];
                return (
                  <View
                    key={idx}
                    style={[
                      styles.verifyRow,
                      idx < checkRows.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <View style={styles.rowLeft}>
                      <View style={styles.iconCircle}>{row.icon}</View>
                      <Text style={styles.rowLabel}>{row.label}</Text>
                    </View>

                    {status === "ok" ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={32}
                        color={colors.success}
                      />
                    ) : status === "fail" ? (
                      <Pressable
                        onPress={() => handleFixItem(idx)}
                        style={styles.allowPill}
                      >
                        <Text style={styles.allowPillText}>{t("allow")}</Text>
                      </Pressable>
                    ) : status === "checking" ? (
                      <ActivityIndicator size="small" color={colors.brand} />
                    ) : (
                      <View style={styles.pendingCircle} />
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={90} color="#FFFFFF" />
            </View>
            <Text style={styles.successText}>{t("verifiedLoading")}</Text>
          </View>
        )}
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
    alignItems: "center",
    paddingTop: 44,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logo: {
    width: 100,
    height: 100,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  headerTitle: {
    ...typography.title,
    color: colors.onBrand,
    textAlign: "center",
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xl,
    alignItems: "center",
  },
  scrollView: {
    width: "100%",
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    paddingBottom: spacing.xl,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  selectedCard: {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: 18,
    padding: spacing.md,
    backgroundColor: colors.surface,
    marginBottom: spacing.xl,
  },
  selectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.sm,
  },
  selectedText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  busPhoto: {
    width: 100,
    height: 76,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  routeInfo: {
    flex: 1,
    gap: 2,
  },
  routeName: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: 2,
  },
  metaText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: "500",
  },
  buttonGroup: {
    gap: spacing.md,
  },
  changeButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: "#6B7280",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  startButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: "#22C55E",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  whiteBtnText: {
    ...typography.button,
    color: "#FFFFFF",
    textAlign: "center",
  },
  verifyCard: {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  verifyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    justifyContent: "center",
    alignItems: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  pendingCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
  },
  allowPill: {
    backgroundColor: colors.brand,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
  },
  allowPillText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  successContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 60,
  },
  successCircle: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: colors.success,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  successText: {
    ...typography.subtitle,
    color: colors.textPrimary,
    textAlign: "center",
  },
});