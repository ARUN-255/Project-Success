import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, StyleSheet, Text, View } from "react-native";
import { clearAuth } from "@/api/client";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing, typography } from "@/theme";

type ErrorType = "not-registered" | "disabled" | "auto-ended" | "no-network";

export default function ErrorStateScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const params = useLocalSearchParams<{ type?: ErrorType }>();

  const errorType: ErrorType = params.type ?? "no-network";

  const config = {
    "not-registered": {
      icon: "account-alert-outline" as const,
      circleBg: colors.warningContainer,
      iconColor: colors.warning,
      title: t("errNotRegisteredTitle"),
      message: t("emailNotRegistered"),
      buttonLabel: t("tryAnotherEmail"),
    },
    disabled: {
      icon: "account-off-outline" as const,
      circleBg: colors.errorContainer,
      iconColor: colors.error,
      title: t("errDisabledTitle"),
      message: t("accountDisabled"),
      buttonLabel: t("backToLogin"),
    },
    "auto-ended": {
      icon: "clock-alert-outline" as const,
      circleBg: colors.warningContainer,
      iconColor: colors.warning,
      title: t("tripAutoEndedTitle"),
      message: t("tripAutoEndedMsg"),
      buttonLabel: t("backToRoutes"),
    },
    "no-network": {
      icon: "wifi-off" as const,
      circleBg: colors.errorContainer,
      iconColor: colors.error,
      title: t("errNoNetworkTitle"),
      message: t("noNetwork"),
      buttonLabel: t("retry"),
    },
  }[errorType];

  const handleAction = async () => {
    if (errorType === "disabled") {
      await clearAuth();
      router.replace("/login");
    } else if (errorType === "not-registered") {
      router.replace("/login");
    } else if (errorType === "auto-ended") {
      router.replace("/routes");
    } else {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/routes");
      }
    }
  };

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
          {config.title}
        </Text>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetInner}>
          <View
            style={[styles.iconCircle, { backgroundColor: config.circleBg }]}
          >
            <MaterialCommunityIcons
              name={config.icon}
              size={80}
              color={config.iconColor}
            />
          </View>

          <Text style={[styles.messageText, { fontFamily: bodyFont }]}>
            {config.message}
          </Text>

          <View style={styles.btnWrap}>
            <PrimaryButton label={config.buttonLabel} onPress={handleAction} />
          </View>
        </View>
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    ...shadows.soft,
  },
  messageText: {
    fontSize: 19,
    lineHeight: 28,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  btnWrap: {
    width: "100%",
  },
});
