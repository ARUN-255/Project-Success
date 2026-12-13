import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { stopBackgroundTracking } from "@/api/locationTask";
import { endTrip } from "@/api/trips";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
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

export default function EndTripScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const params = useLocalSearchParams<{
    tripId: string;
    name: string;
    busNumber: string;
    duration: string;
  }>();

  const tripId = Number(params.tripId);
  const [ending, setEnding] = useState(false);
  const [ended, setEnded] = useState(false);

  const handleConfirmEnd = async () => {
    setEnding(true);
    try {
      await endTrip(tripId);
    } catch {
      // stop local tracking even if offline or already ended
    } finally {
      await stopBackgroundTracking();
      setEnding(false);
      setEnded(true);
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
          {ended ? t("tripEndedTitle") : t("endTripConfirmTitle")}
        </Text>
      </View>

      <View style={styles.sheet}>
        {ended ? (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={84} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>{t("tripEndedSubtitle")}</Text>
            <Text style={[styles.durationText, { fontFamily: bodyFont }]}>
              {t("durationLabel")} : {params.duration ?? "00:00:00"}
            </Text>

            <View style={styles.backBtnWrap}>
              <PrimaryButton
                label={t("backToRoutes")}
                onPress={() => router.replace("/routes")}
              />
            </View>
          </View>
        ) : (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.sheetInner}
            showsVerticalScrollIndicator={false}
          >
            <DriverCard highlighted style={styles.summaryCard}>
              <Text style={styles.routeName}>{params.name}</Text>
              <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                {t("busNoLabel")} : {params.busNumber}
              </Text>
              <Text style={[styles.metaText, { fontFamily: bodyFont }]}>
                {t("durationLabel")} : {params.duration ?? "00:00:00"}
              </Text>
            </DriverCard>

            <Text style={[styles.confirmMsg, { fontFamily: bodyFont }]}>
              {t("endTripConfirmMsg")}
            </Text>

            <View style={styles.buttonGroup}>
              <Pressable
                onPress={handleConfirmEnd}
                disabled={ending}
                accessibilityRole="button"
                accessibilityLabel={t("confirmEndTrip")}
                style={({ pressed }) => [
                  styles.confirmEndButton,
                  pressed && !ending && styles.pressed,
                ]}
              >
                {ending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={[styles.endBtnText, { fontFamily: bodyFont }]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                  >
                    {t("confirmEndTrip")}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => router.back()}
                disabled={ending}
                accessibilityRole="button"
                accessibilityLabel={t("keepRunning")}
                style={({ pressed }) => [
                  styles.keepButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[styles.keepBtnText, { fontFamily: bodyFont }]}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                >
                  {t("keepRunning")}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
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
    paddingBottom: spacing.lg,
  },
  summaryCard: {
    marginBottom: spacing.lg,
    gap: 6,
  },
  routeName: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  metaText: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  confirmMsg: {
    fontSize: 18,
    lineHeight: 26,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  buttonGroup: {
    gap: spacing.md,
  },
  confirmEndButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: colors.error,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    ...shadows.soft,
  },
  keepButton: {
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
  endBtnText: {
    ...typography.button,
    color: "#FFFFFF",
    textAlign: "center",
  },
  keepBtnText: {
    ...typography.button,
    color: colors.textPrimary,
    textAlign: "center",
  },
  successContainer: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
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
  successTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  durationText: {
    fontSize: 18,
    lineHeight: 26,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  backBtnWrap: {
    width: "100%",
  },
});
