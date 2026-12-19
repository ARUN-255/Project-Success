import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import {
  getNotificationPrefsApi,
  sendTestPushApi,
  updateNotificationPrefsApi,
} from "@/api/me";
import { SunriseBackground } from "@/components/SunriseBackground";
import { getStudent } from "@/api/session";
import { useLanguage } from "@/i18n";
import {
  applyOptimisticPrefsToggle,
  prefsFromApi,
} from "@/push/prefs";
import { getNotificationPermissionStatus } from "@/push/pushService";
import { colors, fonts, radii, shadows, spacing, typography } from "@/theme";
import {
  DEFAULT_NOTIFICATION_PREFS,
  getNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
} from "@/utils/settings";

export default function NotificationsScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const [prefs, setPrefs] = useState<NotificationPrefs>(
    DEFAULT_NOTIFICATION_PREFS
  );
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof NotificationPrefs | null>(
    null
  );
  const [osDenied, setOsDenied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [canTestPush, setCanTestPush] = useState(__DEV__);
  const [sendingTest, setSendingTest] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshPermission = useCallback(async () => {
    try {
      const status = await getNotificationPermissionStatus();
      setOsDenied(status === "denied");
    } catch {
      setOsDenied(false);
    }
  }, []);

  const loadPrefs = useCallback(async () => {
    try {
      const cached = await getNotificationPrefs();
      setPrefs(cached);
    } catch {
      // Ignore cache read error
    }
    try {
      const remote = await getNotificationPrefsApi();
      const mapped = prefsFromApi(remote);
      setPrefs(mapped);
      await saveNotificationPrefs(mapped);
    } catch {
      showToast(t("notifLoadError"));
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    if (__DEV__) {
      setCanTestPush(true);
      return;
    }
    getStudent()
      .then((student) => {
        const name = student?.collegeName || "";
        setCanTestPush(name.toLowerCase().includes("demo college"));
      })
      .catch(() => setCanTestPush(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshPermission();
      loadPrefs();
    }, [loadPrefs, refreshPermission])
  );

  const handleSendTestPush = async () => {
    if (sendingTest) return;
    setSendingTest(true);
    try {
      await sendTestPushApi();
      showToast(lang === "ta" ? "சோதனை அறிவிப்பு அனுப்பப்பட்டது." : "Test notification sent.");
    } catch {
      showToast(lang === "ta" ? "அனுப்ப முடியவில்லை (மணிக்கு 3 வரம்பு)." : "Could not send test notification (limit 3/hr).");
    } finally {
      setSendingTest(false);
    }
  };

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshPermission();
      }
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const toggle = async (key: keyof NotificationPrefs) => {
    if (savingKey) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const previous = prefs;
    const optimistic = { ...previous, [key]: !previous[key] };
    setPrefs(optimistic);
    setSavingKey(key);

    const result = await applyOptimisticPrefsToggle(
      previous,
      key,
      updateNotificationPrefsApi
    );
    setPrefs(result.next);
    setSavingKey(null);

    if (result.ok) {
      await saveNotificationPrefs(result.next);
    } else {
      showToast(t("notifSaveError"));
    }
  };

  const rows: Array<{
    key: keyof NotificationPrefs;
    title: string;
    sub: string;
  }> = [
    {
      key: "busStarted",
      title: t("notifBusStarted"),
      sub: t("notifBusStartedSub"),
    },
    {
      key: "busNearStop",
      title: t("notifBusNearStop"),
      sub: t("notifBusNearStopSub"),
    },
    {
      key: "busNotRunning",
      title: t("notifBusNotRunning"),
      sub: t("notifBusNotRunningSub"),
    },
    {
      key: "announcements",
      title: t("notifAnnouncements"),
      sub: t("notifAnnouncementsSub"),
    },
  ];

  return (
    <View style={styles.screen}>
      <View style={styles.headerWrap}>
        <SunriseBackground>{null}</SunriseBackground>
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel={t("goBackA11y")}
            style={styles.backBtn}
          >
            <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
              <Path
                d="M12.5 5L7.5 10L12.5 15"
                stroke={colors.deepNavy}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
          <Text style={styles.headerTitle}>{t("notifTitle")}</Text>
          <Text style={[styles.headerSub, { fontFamily: bodyFont }]}>
            {t("notifSubtitle")}
          </Text>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {osDenied ? (
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                Linking.openSettings();
              }}
              style={styles.osBanner}
              accessibilityRole="button"
            >
              <View style={styles.osBannerText}>
                <Text style={styles.osBannerTitle}>
                  {t("notifOsDisabledTitle")}
                </Text>
                <Text style={[styles.osBannerSub, { fontFamily: bodyFont }]}>
                  {t("notifOsDisabledSub")}
                </Text>
              </View>
              <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M6.75 4.5L11.25 9L6.75 13.5"
                  stroke={colors.deepOrange}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          ) : null}

          {loading ? (
            <ActivityIndicator
              color={colors.deepOrange}
              style={{ marginVertical: spacing.md }}
            />
          ) : null}

          {rows.map((row) => (
            <View key={row.key} style={styles.card}>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{row.title}</Text>
                <Text style={[styles.cardSub, { fontFamily: bodyFont }]}>
                  {row.sub}
                </Text>
              </View>
              <Switch
                value={prefs[row.key]}
                disabled={savingKey === row.key}
                onValueChange={() => toggle(row.key)}
                trackColor={{ false: "#D8D4EB", true: colors.deepOrange }}
                thumbColor={colors.white}
              />
            </View>
          ))}
          {canTestPush ? (
            <Pressable
              onPress={handleSendTestPush}
              disabled={sendingTest}
              style={({ pressed }) => [
                styles.card,
                {
                  justifyContent: "center",
                  backgroundColor: colors.deepOrange,
                  opacity: sendingTest || pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.white, textAlign: "center" }]}>
                {sendingTest
                  ? lang === "ta"
                    ? "அனுப்புகிறது..."
                    : "Sending..."
                  : lang === "ta"
                    ? "சோதனை அறிவிப்பை அனுப்பு"
                    : "Send test notification"}
              </Text>
            </Pressable>
          ) : null}

          <Text style={[styles.footerNote, { fontFamily: bodyFont }]}>
            {t("notifFooter")}
          </Text>
        </ScrollView>

        {toast ? (
          <View style={styles.toastWrap} pointerEvents="none">
            <View style={styles.toastCard}>
              <Text style={[styles.toastText, { fontFamily: bodyFont }]}>
                {toast}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.deepOrange },
  headerWrap: { overflow: "hidden", paddingBottom: spacing.lg },
  headerContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    gap: 6,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
    ...shadows.soft,
  },
  headerTitle: {
    ...typography.headline,
    color: colors.white,
  },
  headerSub: {
    fontSize: 16,
    color: "rgba(255,255,255,0.92)",
  },
  sheet: {
    flex: 1,
    backgroundColor: "#F6F5FB",
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: "hidden",
  },
  sheetContent: {
    padding: spacing.pageMargin,
    gap: 12,
    paddingBottom: spacing.xl * 2,
  },
  osBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: "#FFF4EC",
    borderWidth: 1,
    borderColor: "#FBD5B5",
  },
  osBannerText: { flex: 1, gap: 2 },
  osBannerTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 16,
    color: colors.deepNavy,
  },
  osBannerSub: {
    fontSize: 14,
    color: colors.deepOrange,
    fontWeight: "600",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  cardText: { flex: 1, gap: 4 },
  cardTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.deepNavy,
  },
  cardSub: {
    fontSize: 15,
    color: colors.textSecondary,
  },
  footerNote: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.sm,
  },
  toastWrap: {
    position: "absolute",
    left: spacing.pageMargin,
    right: spacing.pageMargin,
    bottom: spacing.lg,
    alignItems: "center",
  },
  toastCard: {
    backgroundColor: colors.deepNavy,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    paddingVertical: 11,
    ...shadows.sheet,
  },
  toastText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
});
