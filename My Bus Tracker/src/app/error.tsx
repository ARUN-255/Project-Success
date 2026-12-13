import { StatusBar } from "expo-status-bar";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, StyleSheet, Text, View } from "react-native";
import { clearAuth } from "@/api/client";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";

type ErrorType = "not-registered" | "disabled" | "auto-ended" | "no-network";

export default function ErrorStateScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const params = useLocalSearchParams<{ type?: ErrorType }>();

  const errorType: ErrorType = params.type ?? "no-network";

  const config = {
    "not-registered": {
      icon: "account-alert-outline" as const,
      circleBg: "#FEF3C7",
      iconColor: colors.warning,
      title: t("errNotRegisteredTitle"),
      message: t("emailNotRegistered"),
      buttonLabel: t("tryAnotherEmail"),
    },
    disabled: {
      icon: "account-off-outline" as const,
      circleBg: colors.errorBg,
      iconColor: colors.error,
      title: t("errDisabledTitle"),
      message: t("accountDisabled"),
      buttonLabel: t("backToLogin"),
    },
    "auto-ended": {
      icon: "clock-alert-outline" as const,
      circleBg: "#FEF3C7",
      iconColor: colors.warning,
      title: t("tripAutoEndedTitle"),
      message: t("tripAutoEndedMsg"),
      buttonLabel: t("backToRoutes"),
    },
    "no-network": {
      icon: "wifi-off" as const,
      circleBg: colors.errorBg,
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
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>{config.title}</Text>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetInner}>
          <View
            style={[styles.iconCircle, { backgroundColor: config.circleBg }]}
          >
            <MaterialCommunityIcons
              name={config.icon}
              size={84}
              color={config.iconColor}
            />
          </View>

          <Text style={styles.messageText}>{config.message}</Text>

          <View style={styles.btnWrap}>
            <PrimaryButton label={config.buttonLabel} onPress={handleAction} />
          </View>
        </View>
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
    width: 96,
    height: 96,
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: "center",
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  iconCircle: {
    width: 150,
    height: 150,
    borderRadius: 75,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  messageText: {
    ...typography.subtitle,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 28,
    marginBottom: spacing.xl,
  },
  btnWrap: {
    width: "100%",
  },
});