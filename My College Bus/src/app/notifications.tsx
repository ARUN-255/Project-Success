import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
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

  useEffect(() => {
    getNotificationPrefs().then(setPrefs);
  }, []);

  const toggle = async (key: keyof NotificationPrefs) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await saveNotificationPrefs(next);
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
                onValueChange={() => toggle(row.key)}
                trackColor={{ false: "#D8D4EB", true: colors.deepOrange }}
                thumbColor={colors.white}
              />
            </View>
          ))}
          <Text style={[styles.footerNote, { fontFamily: bodyFont }]}>
            {t("notifFooter")}
          </Text>
        </ScrollView>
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
});
