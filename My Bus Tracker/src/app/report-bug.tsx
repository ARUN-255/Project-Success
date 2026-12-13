import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { submitBugReport, uploadBugScreenshot } from "@/api/bugReports";
import { ApiError } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing, typography } from "@/theme";

export default function ReportBugScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [description, setDescription] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>("image/jpeg");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setImageMime(result.assets[0].mimeType ?? "image/jpeg");
    }
  };

  const handleSubmit = async () => {
    const cleanDesc = description.trim();
    if (!cleanDesc) {
      setError(t("bugDescriptionRequired"));
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      let screenshotUrl: string | null = null;
      if (imageUri) {
        screenshotUrl = await uploadBugScreenshot(imageUri, imageMime);
      }
      await submitBugReport(cleanDesc, screenshotUrl);
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setError(t("noNetwork"));
      } else {
        setError(t("genericError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          {!sent ? (
            <View style={styles.topActions}>
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel={t("backToRoutes")}
                style={({ pressed }) => [
                  styles.backBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="arrow-back"
                  size={24}
                  color={colors.textPrimary}
                />
              </Pressable>
            </View>
          ) : null}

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
            {sent ? t("bugSentTitle") : t("reportBugTitle")}
          </Text>
        </View>

        <View style={styles.sheet}>
          {sent ? (
            <View style={styles.successContainer}>
              <View style={styles.successCircle}>
                <Ionicons name="checkmark" size={84} color="#FFFFFF" />
              </View>
              <Text style={styles.successText}>{t("bugSentSubtitle")}</Text>
              <View style={styles.fullWidth}>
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
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {error ? (
                <View style={styles.errorBox}>
                  <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                    {error}
                  </Text>
                </View>
              ) : null}

              <Text style={[styles.label, { fontFamily: bodyFont }]}>
                {t("bugDescLabel")}
              </Text>
              <TextInput
                style={[styles.textArea, { fontFamily: bodyFont }]}
                value={description}
                onChangeText={setDescription}
                placeholder={t("bugDescPlaceholder")}
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
              />

              {imageUri ? (
                <DriverCard style={styles.previewCard}>
                  <Image
                    source={{ uri: imageUri }}
                    style={styles.previewImage}
                    resizeMode="cover"
                  />
                  <Pressable
                    onPress={() => setImageUri(null)}
                    accessibilityRole="button"
                    accessibilityLabel={t("removeScreenshot")}
                    style={({ pressed }) => [
                      styles.removeBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={colors.error}
                    />
                    <Text style={[styles.removeText, { fontFamily: bodyFont }]}>
                      {t("removeScreenshot")}
                    </Text>
                  </Pressable>
                </DriverCard>
              ) : (
                <Pressable
                  onPress={handlePickImage}
                  accessibilityRole="button"
                  accessibilityLabel={t("attachScreenshot")}
                  style={({ pressed }) => [
                    styles.attachBox,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="image-outline"
                    size={26}
                    color={colors.sunriseStart}
                  />
                  <Text style={[styles.attachText, { fontFamily: bodyFont }]}>
                    {t("attachScreenshot")}
                  </Text>
                </Pressable>
              )}

              <PrimaryButton
                label={t("submitReport")}
                onPress={handleSubmit}
                loading={submitting}
              />
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    alignItems: "center",
    paddingTop: 44,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  topActions: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    justifyContent: "flex-start",
    marginBottom: spacing.xs,
  },
  backBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.92)",
    justifyContent: "center",
    alignItems: "center",
    ...shadows.soft,
  },
  logoWrap: {
    width: 80,
    height: 80,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: 6,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.xs,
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
    paddingBottom: spacing.xl,
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 16,
    lineHeight: 22,
    textAlign: "center",
  },
  label: {
    ...typography.label,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  textArea: {
    width: "100%",
    minHeight: 136,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  attachBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 60,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.sunriseStart,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.lg,
  },
  attachText: {
    fontSize: 17,
    lineHeight: 22,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  previewCard: {
    padding: 0,
    overflow: "hidden",
    marginBottom: spacing.lg,
  },
  previewImage: {
    width: "100%",
    height: 170,
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 56,
    paddingVertical: 12,
    backgroundColor: colors.errorContainer,
  },
  removeText: {
    fontSize: 16,
    color: colors.error,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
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
  successText: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  fullWidth: {
    width: "100%",
  },
});
