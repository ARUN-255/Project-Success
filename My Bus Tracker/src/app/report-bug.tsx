import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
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
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";

export default function ReportBugScreen() {
  const router = useRouter();
  const { t } = useLanguage();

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
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar style="light" />
      <View style={styles.header}>
        {!sent ? (
          <View style={styles.topActions}>
            <Pressable onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons
                name="arrow-back"
                size={22}
                color={colors.textPrimary}
              />
            </Pressable>
          </View>
        ) : null}

        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.headerTitle}>
          {sent ? t("bugSentTitle") : t("reportBugTitle")}
        </Text>
      </View>

      <View style={styles.sheet}>
        {sent ? (
          <View style={styles.successContainer}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={90} color="#FFFFFF" />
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
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>{t("bugDescLabel")}</Text>
            <TextInput
              style={styles.textArea}
              value={description}
              onChangeText={setDescription}
              placeholder={t("bugDescPlaceholder")}
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
            />

            {imageUri ? (
              <View style={styles.previewCard}>
                <Image
                  source={{ uri: imageUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
                <Pressable
                  onPress={() => setImageUri(null)}
                  style={styles.removeBtn}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                  <Text style={styles.removeText}>{t("removeScreenshot")}</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={handlePickImage} style={styles.attachBox}>
                <Ionicons
                  name="image-outline"
                  size={26}
                  color={colors.textPrimary}
                />
                <Text style={styles.attachText}>{t("attachScreenshot")}</Text>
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
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
  },
  header: {
    alignItems: "center",
    paddingTop: 40,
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
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    width: 90,
    height: 90,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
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
    alignItems: "center",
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
    backgroundColor: colors.errorBg,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  textArea: {
    width: "100%",
    minHeight: 130,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 16,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  attachBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.textPrimary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
  },
  attachText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  previewCard: {
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    overflow: "hidden",
    marginBottom: spacing.lg,
  },
  previewImage: {
    width: "100%",
    height: 160,
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    backgroundColor: colors.errorBg,
  },
  removeText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.error,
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
  successText: {
    ...typography.subtitle,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  fullWidth: {
    width: "100%",
  },
});