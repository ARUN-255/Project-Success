import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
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
import { API_BASE_URL } from "@/api/client";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";

export default function PermissionsScreen() {
  const router = useRouter();
  const { t } = useLanguage();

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
    } catch {
      // ignore check error
    }
  }, []);

  useEffect(() => {
    refreshSystemPermissions();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshSystemPermissions();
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

  const completedCount = [
    locationDone,
    alwaysDone,
    notificationsDone,
    batteryDone,
    dataDone,
  ].filter(Boolean).length;

  const allReady =
    completedCount === 5 && termsChecked && privacyChecked;

  const handleEnter = () => {
    if (!allReady) return;
    setSubmitted(true);
    setTimeout(() => {
      router.replace("/routes");
    }, 1500);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>
          {submitted ? t("permissionsAllowed") : t("grantPermissions")}
        </Text>
      </View>

      <View style={styles.sheet}>
        {submitted ? (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={90} color="#FFFFFF" />
            </View>
            <Text style={styles.successText}>{t("successLoading")}</Text>
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.progressBox}>
              <Text style={styles.progressLabel}>{t("progressLabel")}</Text>
              <View style={styles.dotsRow}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <View
                    key={i}
                    style={[
                      styles.progressDot,
                      i < completedCount && styles.progressDotFilled,
                    ]}
                  />
                ))}
              </View>
            </View>

            <View style={styles.checklistCard}>
              <PermissionRow
                icon={
                  <Ionicons
                    name="location-outline"
                    size={26}
                    color={colors.textPrimary}
                  />
                }
                label={t("permTurnOnLocation")}
                done={locationDone}
                pendingLabel={t("turnOn")}
                doneLabel={t("done")}
                onPress={handleTurnOnLocation}
              />

              <PermissionRow
                icon={
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={26}
                    color={colors.textPrimary}
                  />
                }
                label={t("permAllowAlways")}
                done={alwaysDone}
                pendingLabel={t("allow")}
                doneLabel={t("allowed")}
                onPress={handleAllowAlways}
              />

              <PermissionRow
                icon={
                  <Ionicons
                    name="notifications-outline"
                    size={26}
                    color={colors.textPrimary}
                  />
                }
                label={t("permAllowNotifications")}
                done={notificationsDone}
                pendingLabel={t("allow")}
                doneLabel={t("allowed")}
                onPress={handleAllowNotifications}
              />

              <PermissionRow
                icon={
                  <MaterialCommunityIcons
                    name="battery-outline"
                    size={26}
                    color={colors.textPrimary}
                  />
                }
                label={t("permDontRestrict")}
                done={batteryDone}
                pendingLabel={t("openSettings")}
                doneLabel={t("done")}
                onPress={handleDontRestrict}
              />

              <PermissionRow
                icon={
                  <MaterialCommunityIcons
                    name="cellphone-wireless"
                    size={26}
                    color={colors.textPrimary}
                  />
                }
                label={t("permKeepDataOn")}
                done={dataDone}
                pendingLabel={t("turnOn")}
                doneLabel={t("done")}
                onPress={handleKeepDataOn}
                isLast
              />
            </View>

            <View style={styles.legalRow}>
              <View style={styles.legalItem}>
                <Pressable
                  onPress={() => setTermsChecked((v) => !v)}
                  style={[
                    styles.checkbox,
                    termsChecked && styles.checkboxChecked,
                  ]}
                >
                  {termsChecked ? (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  ) : null}
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(t("termsLabel"), t("termsSummary"))
                  }
                >
                  <Text style={styles.legalText}>{t("termsLabel")}</Text>
                </Pressable>
              </View>

              <View style={styles.legalItem}>
                <Pressable
                  onPress={() => setPrivacyChecked((v) => !v)}
                  style={[
                    styles.checkbox,
                    privacyChecked && styles.checkboxChecked,
                  ]}
                >
                  {privacyChecked ? (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  ) : null}
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(t("privacyLabel"), t("privacySummary"))
                  }
                >
                  <Text style={styles.legalText}>{t("privacyLabel")}</Text>
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={handleEnter}
              disabled={!allReady}
              style={({ pressed }) => [
                styles.enterButton,
                allReady ? styles.enterButtonActive : styles.enterButtonDisabled,
                pressed && allReady && styles.enterButtonPressed,
              ]}
            >
              <Text
                style={[
                  styles.enterButtonText,
                  allReady && styles.enterButtonTextActive,
                ]}
              >
                {t("enterBtn")}
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function PermissionRow({
  icon,
  label,
  done,
  pendingLabel,
  doneLabel,
  onPress,
  isLast = false,
}: {
  icon: React.ReactNode;
  label: string;
  done: boolean;
  pendingLabel: string;
  doneLabel: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, !isLast && styles.rowBorder]}>
      <View style={styles.rowLeft}>
        <View style={styles.iconCircle}>{icon}</View>
        <Text style={styles.rowLabel}>{label}</Text>
      </View>

      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.pillButton,
          done ? styles.pillDone : styles.pillPending,
          pressed && styles.pillPressed,
        ]}
      >
        <Text style={styles.pillText}>{done ? doneLabel : pendingLabel}</Text>
      </Pressable>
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
    paddingTop: 42,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  headerTitle: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    alignItems: "center",
  },
  scrollView: {
    width: "100%",
  },
  sheetScroll: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    paddingBottom: spacing.xl,
  },
  progressBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  progressLabel: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 8,
  },
  progressDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  progressDotFilled: {
    backgroundColor: colors.brand,
  },
  checklistCard: {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    gap: 8,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  pillButton: {
    minWidth: 94,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  pillPending: {
    backgroundColor: "#6B7280",
  },
  pillDone: {
    backgroundColor: colors.success,
  },
  pillPressed: {
    opacity: 0.8,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },
  legalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.lg,
    paddingHorizontal: 4,
    gap: 8,
  },
  legalItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  checkboxChecked: {
    backgroundColor: "#1D4ED8",
    borderColor: "#1D4ED8",
  },
  legalText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  enterButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  enterButtonDisabled: {
    backgroundColor: "#6B7280",
  },
  enterButtonActive: {
    backgroundColor: colors.brand,
    elevation: 2,
  },
  enterButtonPressed: {
    backgroundColor: colors.brandPressed,
    transform: [{ scale: 0.97 }],
  },
  enterButtonText: {
    ...typography.button,
    color: "#FFFFFF",
  },
  enterButtonTextActive: {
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