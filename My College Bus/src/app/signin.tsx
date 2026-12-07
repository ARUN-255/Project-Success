import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "@/i18n";
import { colors, fonts, spacing, typography } from "@/theme";
import { useSignupSession } from "@/utils/signupSession";

export default function SignInPlaceholderScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { lookup } = useSignupSession();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.name}>{lookup?.name ?? ""}</Text>
      <Text style={[styles.sub, { fontFamily: bodyFont }]}>
        {t("signinNextNote")}
      </Text>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t("goBackA11y")}
        style={styles.backLink}
      >
        <Text style={[styles.backText, { fontFamily: bodyFont }]}>
          {t("goBackA11y")}
        </Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.sm,
  },
  name: {
    ...typography.headline,
    color: colors.deepNavy,
    textAlign: "center",
  },
  sub: {
    ...typography.bodyLg,
    color: colors.textSecondary,
    textAlign: "center",
  },
  backLink: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backText: {
    ...typography.bodyMd,
    color: colors.deepOrange,
  },
});