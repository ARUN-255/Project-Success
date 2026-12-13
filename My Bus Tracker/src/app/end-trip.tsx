import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { stopBackgroundTracking } from "@/api/locationTask";
import { endTrip } from "@/api/trips";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";

export default function EndTripScreen() {
  const router = useRouter();
  const { t } = useLanguage();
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
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>
          {ended ? t("tripEndedTitle") : t("endTripConfirmTitle")}
        </Text>
      </View>

      <View style={styles.sheet}>
        {ended ? (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={90} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>{t("tripEndedSubtitle")}</Text>
            <Text style={styles.durationText}>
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
          <View style={styles.sheetInner}>
            <View style={styles.summaryCard}>
              <Text style={styles.routeName}>{params.name}</Text>
              <Text style={styles.metaText}>
                {t("busNoLabel")} : {params.busNumber}
              </Text>
              <Text style={styles.metaText}>
                {t("durationLabel")} : {params.duration ?? "00:00:00"}
              </Text>
            </View>

            <Text style={styles.confirmMsg}>{t("endTripConfirmMsg")}</Text>

            <View style={styles.buttonGroup}>
              <Pressable
                onPress={() => router.back()}
                disabled={ending}
                style={({ pressed }) => [
                  styles.keepButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.btnText}>{t("keepRunning")}</Text>
              </Pressable>

              <Pressable
                onPress={handleConfirmEnd}
                disabled={ending}
                style={({ pressed }) => [
                  styles.confirmEndButton,
                  pressed && !ending && styles.pressed,
                ]}
              >
                {ending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnText}>{t("confirmEndTrip")}</Text>
                )}
              </Pressable>
            </View>
          </View>
        )}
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
  },
  summaryCard: {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    borderRadius: 18,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: 4,
  },
  routeName: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: 4,
  },
  metaText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  confirmMsg: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  buttonGroup: {
    gap: spacing.md,
  },
  keepButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: "#6B7280",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  confirmEndButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: colors.error,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  btnText: {
    ...typography.button,
    color: "#FFFFFF",
  },
  successContainer: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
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
  successTitle: {
    ...typography.subtitle,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  durationText: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  backBtnWrap: {
    width: "100%",
  },
});