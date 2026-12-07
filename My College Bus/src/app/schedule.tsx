import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomTabBar } from "@/components/BottomTabBar";
import { useLanguage } from "@/i18n";
import { colors, fonts, spacing, typography } from "@/theme";

export default function ScheduleScreen() {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={["top"]} style={styles.content}>
        <Text style={styles.title}>{t("tabSchedule")}</Text>
        <Text style={[styles.sub, { fontFamily: bodyFont }]}>
          {t("schedulePlaceholderSub")}
        </Text>
      </SafeAreaView>
      <BottomTabBar active="schedule" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F4F2FA",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.sm,
  },
  title: {
    ...typography.headline,
    color: colors.deepNavy,
  },
  sub: {
    ...typography.bodyLg,
    color: colors.textSecondary,
    textAlign: "center",
  },
});