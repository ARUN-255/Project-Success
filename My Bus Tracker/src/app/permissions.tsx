import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { API_BASE_URL } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { StatusChip } from "@/components/StatusChip";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

export default function PermissionsScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [locationDone, setLocationDone] = useState(false);
  const [alwaysDone, setAlwaysDone] = useState(false);
  const [notificationsDone, setNotificationsDone] = useState(false);
  const [batteryDone, setBatteryDone] = useState(false);
  const [dataDone, setDataDone] = useState(false);

  const [termsChecked, setTermsChecked] = useState(false);
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [openedBatterySettings, setOpenedBatterySettings] = useState(false);

  const refreshSystemPermissions = useCallback(async () => {
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      const gpsOn = await Location.hasServicesEnabledAsync();
      setLocationDone(fg.status === "granted" && gpsOn);

      const bg = await Location.getBackgroundPermissionsAsync();
      setAlwaysDone(bg.status === "granted");

      if (Platform.OS === "android" && Platform.Version >= 33) {
        const notif = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
        setNotificationsDone(notif);
      } else {
        setNotificationsDone(true);
      }

      try {
        const res = await fetch(`${API_BASE_URL}/api/v1/colleges`, { method: "GET" });
        setDataDone(res.ok);
      } catch {
        setDataDone(false);
      }
    } catch {
      // ignore check error
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => {
      void refreshSystemPermissions();
    });
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshSystemPermissions();
        if (openedBatterySettings) {
          setBatteryDone(true);
          setOpenedBatterySettings(false);
        }
      }
    });
    return () => sub.remove();
  }, [refreshSystemPermissions, openedBatterySettings]);

  const handleTurnOnLocation = async () => {
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      const gpsOn = await Location.hasServicesEnabledAsync();
      if (fg.status === "granted" && gpsOn) {
        setLocationDone(true);
      } else if (fg.status === "granted" && !gpsOn) {
        if (Platform.OS === "android") {
          try {
            await Location.enableNetworkProviderAsync();
            const nowOn = await Location.hasServicesEnabledAsync();
            setLocationDone(nowOn);
            return;
          } catch {
            try {
              await Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS");
              return;
            } catch {
              await Linking.openSettings();
              return;
            }
          }
        }
        Alert.alert(t("permTurnOnLocation"), t("enableGpsAlert"));
      } else if (!fg.canAskAgain) {
        await Linking.openSettings();
      }
    } catch {
      await Linking.openSettings();
    }
  };

  const handleAllowAlways = async () => {
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      if (fg.status !== "granted") {
        await Location.requestForegroundPermissionsAsync();
      }
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status === "granted") {
        setAlwaysDone(true);
      } else {
        await Linking.openSettings();
      }
    } catch {
      await Linking.openSettings();
    }
  };

  const handleAllowNotifications = async () => {
    try {
      if (Platform.OS === "android" && Platform.Version >= 33) {
        const res = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
        );
        if (res === PermissionsAndroid.RESULTS.GRANTED) {
          setNotificationsDone(true);
        } else {
          await Linking.openSettings();
        }
      } else {
        setNotificationsDone(true);
      }
    } catch {
      await Linking.openSettings();
    }
  };

  const handleDontRestrict = async () => {
    setOpenedBatterySettings(true);
    await Linking.openSettings();
  };

  const handleKeepDataOn = async () => {
    try {
      await fetch(`${API_BASE_URL}/api/v1/colleges`, { method: "GET" });
      setDataDone(true);
    } catch {
      Alert.alert(t("permKeepDataOn"), t("noDataAlert"));
    }
  };

  const steps = [
    {
      key: "location",
      icon: (
        <Ionicons name="location-outline" size={26} color={colors.sunriseStart} />
      ),
      label: t("permTurnOnLocation"),
      done: locationDone,
      pendingLabel: t("turnOn"),
      doneLabel: t("done"),
      onPress: handleTurnOnLocation,
    },
    {
      key: "always",
      icon: (
        <MaterialCommunityIcons
          name="lock-outline"
          size={26}
          color={colors.sunriseStart}
        />
      ),
      label: t("permAllowAlways"),
      done: alwaysDone,
      pendingLabel: t("allow"),
      doneLabel: t("allowed"),
      onPress: handleAllowAlways,
    },
    {
      key: "notifications",
      icon: (
        <Ionicons
          name="notifications-outline"
          size={26}
          color={colors.sunriseStart}
        />
      ),
      label: `${t("permAllowNotifications")} (${t("optionalLabel")})`,
      done: notificationsDone,
      pendingLabel: t("allow"),
      doneLabel: t("allowed"),
      onPress: handleAllowNotifications,
    },
    {
      key: "battery",
      icon: (
        <MaterialCommunityIcons
          name="battery-outline"
          size={26}
          color={colors.sunriseStart}
        />
      ),
      label: `${t("permDontRestrict")} (${t("optionalLabel")})`,
      done: batteryDone,
      pendingLabel: t("openSettings"),
      doneLabel: t("done"),
      onPress: handleDontRestrict,
    },
    {
      key: "data",
      icon: (
        <MaterialCommunityIcons
          name="cellphone-wireless"
          size={26}
          color={colors.sunriseStart}
        />
      ),
      label: t("permKeepDataOn"),
      done: dataDone,
      pendingLabel: t("turnOn"),
      doneLabel: t("done"),
      onPress: handleKeepDataOn,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const activeStepKey = steps.find((s) => !s.done)?.key ?? null;
  const requiredReady = locationDone && alwaysDone && dataDone;
  const allReady = requiredReady && termsChecked && privacyChecked;

  const handleEnter = () => {
    if (!allReady) return;
    setSubmitted(true);
    setTimeout(() => {
      router.replace("/routes");
    }, 1500);
  };

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <SafeAreaView edges={["top"]} style={styles.header}>
        <View style={styles.logoCard}>
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
        <Text
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={styles.headerTitle}
        >
          {submitted ? t("permissionsAllowed") : t("grantPermissions")}
        </Text>
        {!submitted ? (
          <View style={styles.progressPill}>
            <Text style={[styles.progressPillText, { fontFamily: bodyFont }]}>
              {t("progressLabel")} {completedCount} / 5
            </Text>
          </View>
        ) : null}
      </SafeAreaView>

      <View style={styles.sheet}>
        {submitted ? (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={88} color="#FFFFFF" />
            </View>
            <Text style={[styles.successText, { fontFamily: bodyFont }]}>
              {t("successLoading")}
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.cardsStack}>
              {steps.map((step) => {
                const isCurrent = step.key === activeStepKey;
                return (
                  <DriverCard
                    key={step.key}
                    highlighted={isCurrent}
                    style={styles.stepCard}
                  >
                    <View style={styles.stepTopRow}>
                      <View style={styles.iconCircle}>{step.icon}</View>
                      <StatusChip
                        label={step.done ? step.doneLabel : step.pendingLabel}
                        variant={step.done ? "ready" : "warning"}
                      />
                    </View>

                    <Text
                      numberOfLines={3}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={[styles.stepLabel, { fontFamily: bodyFont }]}
                    >
                      {step.label}
                    </Text>

                    {isCurrent ? (
                      <PrimaryButton
                        label={step.pendingLabel}
                        onPress={step.onPress}
                      />
                    ) : !step.done ? (
                      <Pressable
                        onPress={step.onPress}
                        accessibilityRole="button"
                        accessibilityLabel={step.pendingLabel}
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.secondaryBtnText,
                            { fontFamily: bodyFont },
                          ]}
                        >
                          {step.pendingLabel}
                        </Text>
                      </Pressable>
                    ) : null}
                  </DriverCard>
                );
              })}
            </View>

            <View style={styles.legalGroup}>
              <View style={styles.legalRow}>
                <Pressable
                  onPress={() => setTermsChecked((v) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: termsChecked }}
                  style={styles.legalCheckHit}
                >
                  <View
                    style={[
                      styles.checkbox,
                      termsChecked && styles.checkboxChecked,
                    ]}
                  >
                    {termsChecked ? (
                      <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                    ) : null}
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => Alert.alert(t("termsLabel"), t("termsSummary"))}
                  style={styles.legalTextHit}
                >
                  <Text style={[styles.legalText, { fontFamily: bodyFont }]}>
                    {t("termsLabel")}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.legalRow}>
                <Pressable
                  onPress={() => setPrivacyChecked((v) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: privacyChecked }}
                  style={styles.legalCheckHit}
                >
                  <View
                    style={[
                      styles.checkbox,
                      privacyChecked && styles.checkboxChecked,
                    ]}
                  >
                    {privacyChecked ? (
                      <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                    ) : null}
                  </View>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(t("privacyLabel"), t("privacySummary"))
                  }
                  style={styles.legalTextHit}
                >
                  <Text style={[styles.legalText, { fontFamily: bodyFont }]}>
                    {t("privacyLabel")}
                  </Text>
                </Pressable>
              </View>
            </View>

            <PrimaryButton
              label={t("enterBtn")}
              onPress={handleEnter}
              disabled={!allReady}
            />
          </ScrollView>
        )}
      </View>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.xs,
  },
  logoCard: {
    width: 84,
    height: 84,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: 6,
    justifyContent: "center",
    alignItems: "center",
    ...shadows.sunrise,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.md,
  },
  headerTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.onBrand,
    textAlign: "center",
  },
  progressPill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.24)",
  },
  progressPillText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.onBrand,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surfaceContainer,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.lg,
    alignItems: "center",
    ...shadows.sheet,
  },
  scrollView: {
    width: "100%",
  },
  sheetScroll: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  cardsStack: {
    gap: spacing.md,
  },
  stepCard: {
    gap: spacing.sm,
  },
  stepTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerHigh,
    justifyContent: "center",
    alignItems: "center",
  },
  stepLabel: {
    fontSize: 19,
    lineHeight: 27,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  secondaryBtn: {
    width: "100%",
    minHeight: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.md,
  },
  secondaryBtnText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  legalGroup: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  legalRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    paddingHorizontal: spacing.sm,
  },
  legalCheckHit: {
    width: 48,
    height: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.outline,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  checkboxChecked: {
    backgroundColor: colors.sunriseStart,
    borderColor: colors.sunriseStart,
  },
  legalTextHit: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
  },
  legalText: {
    fontSize: 16,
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
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.success,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  successText: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
  },
});
