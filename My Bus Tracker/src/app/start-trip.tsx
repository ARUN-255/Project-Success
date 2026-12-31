import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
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
  getDeviceId,
  getStoredDriver,
  type StoredDriver,
} from "@/api/client";
import { saveLastRouteId } from "@/api/routes";
import { startTrip } from "@/api/trips";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { StatusChip } from "@/components/StatusChip";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  buttonMetrics,
  colors,
  fonts,
  radius,
  shadows,
  spacing,
  typography,
} from "@/theme";

type ViewMode = "ready" | "verifying" | "verified";
type CheckStatus = "pending" | "checking" | "ok" | "fail";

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
        const res = await fetch(`${API_BASE_URL}/api/v1/colleges`, { method: "GET" });
        return res.ok;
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
        const deviceId = await getDeviceId();
        const trip = await startTrip(Number(params.routeId), deviceId);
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
        <Ionicons name="location-outline" size={24} color={colors.sunriseStart} />
      ),
    },
    {
      label: t("permAllowAlways"),
      icon: (
        <MaterialCommunityIcons
          name="lock-outline"
          size={24}
          color={colors.sunriseStart}
        />
      ),
    },
    {
      label: t("permAllowNotifications"),
      icon: (
        <Ionicons
          name="notifications-outline"
          size={24}
          color={colors.sunriseStart}
        />
      ),
    },
    {
      label: t("permDontRestrict"),
      icon: (
        <MaterialCommunityIcons
          name="battery-outline"
          size={24}
          color={colors.sunriseStart}
        />
      ),
    },
    {
      label: t("permKeepDataOn"),
      icon: (
        <MaterialCommunityIcons
          name="cellphone-wireless"
          size={24}
          color={colors.sunriseStart}
        />
      ),
    },
  ];

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.logoWrap}>
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
        <Text
          style={styles.headerTitle}
          numberOfLines={2}
          adjustsFontSizeToFit
        >
          {headerTitle}
        </Text>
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
                <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <DriverCard highlighted style={styles.selectedCard}>
              <View style={styles.selectedBadge}>
                <StatusChip label={t("selected")} variant="ready" />
              </View>

              <View style={styles.cardRow}>
                {params.photoUrl ? (
                  <Image
                    source={{ uri: params.photoUrl }}
                    style={styles.busPhoto}
                    resizeMode="cover"
                  />
                ) : null}

                <View style={styles.routeInfo}>
                  <Text style={styles.routeName}>{params.name}</Text>
                  <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                    {t("busNoLabel")} : {params.busNumber}
                  </Text>
                  <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                    {t("busTypeLabel")} : {params.busType}
                  </Text>
                  <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                    {t("regNoLabel")} : {params.registrationNumber}
                  </Text>
                  <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                    {t("driverLabel")} : {driver?.name ?? "-"}
                  </Text>
                </View>
              </View>
            </DriverCard>

            <View style={styles.buttonGroup}>
              <PrimaryButton
                label={t("startSharingLocation")}
                onPress={() => {
                  setError(null);
                  setMode("verifying");
                }}
              />

              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel={t("changeRoute")}
                style={({ pressed }) => [
                  styles.changeButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[styles.changeBtnText, { fontFamily: bodyFont }]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                >
                  {t("changeRoute")}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        ) : mode === "verifying" ? (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.sheetInner}
            showsVerticalScrollIndicator={false}
          >
            <DriverCard style={styles.verifyCard}>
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
                      <Text style={[styles.rowLabel, { fontFamily: bodyFont }]}>
                        {row.label}
                      </Text>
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
                        accessibilityRole="button"
                        accessibilityLabel={t("allow")}
                        style={({ pressed }) => [
                          styles.allowPill,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[styles.allowPillText, { fontFamily: bodyFont }]}
                        >
                          {t("allow")}
                        </Text>
                      </Pressable>
                    ) : status === "checking" ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.sunriseStart}
                      />
                    ) : (
                      <View style={styles.pendingCircle} />
                    )}
                  </View>
                );
              })}
            </DriverCard>
          </ScrollView>
        ) : (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={84} color="#FFFFFF" />
            </View>
            <Text style={styles.successText}>{t("verifiedLoading")}</Text>
          </View>
        )}
      </View>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    paddingTop: 50,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logoWrap: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: 6,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.sm,
  },
  headerTitle: {
    ...typography.title,
    fontFamily: fonts.headingExtraBold,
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
    ...shadows.sheet,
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
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  selectedCard: {
    marginBottom: spacing.xl,
  },
  selectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  busPhoto: {
    width: 100,
    height: 76,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceContainer,
  },
  routeInfo: {
    flex: 1,
    gap: 3,
  },
  routeName: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  metaText: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  buttonGroup: {
    gap: spacing.md,
  },
  changeButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  changeBtnText: {
    ...typography.button,
    color: colors.textPrimary,
    textAlign: "center",
  },
  verifyCard: {
    paddingVertical: spacing.xs,
  },
  verifyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 60,
    paddingVertical: 12,
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
  },
  rowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    justifyContent: "center",
    alignItems: "center",
  },
  rowLabel: {
    flex: 1,
    flexShrink: 1,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  pendingCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.outlineVariant,
  },
  allowPill: {
    backgroundColor: colors.sunriseStart,
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.full,
    justifyContent: "center",
    alignItems: "center",
  },
  allowPillText: {
    fontSize: 15,
    color: colors.onBrand,
  },
  successContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 60,
  },
  successCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.success,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    ...shadows.soft,
  },
  successText: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.textPrimary,
    textAlign: "center",
  },
});
