import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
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
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { submitBugReport, uploadBugScreenshot } from "@/api/bugReports";
import { ApiError } from "@/api/client";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, gradients, radii, shadows, spacing, typography } from "@/theme";

export default function BugReportScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [description, setDescription] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState("image/jpeg");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePickImage = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        setImageUri(result.assets[0].uri);
        setImageMime(result.assets[0].mimeType ?? "image/jpeg");
      }
    } catch {
      setErrorMsg(t("trackErrorSub"));
    }
  };

  const handleSubmit = async () => {
    const clean = description.trim();
    if (!clean) {
      setErrorMsg(t("bugRequired"));
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorMsg(null);
    setSubmitting(true);

    try {
      let screenshotUrl: string | null = null;
      if (imageUri) {
        screenshotUrl = await uploadBugScreenshot(imageUri, imageMime);
      }
      await submitBugReport(clean, screenshotUrl);
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setErrorMsg(t("trackNoInternetSub"));
      } else if (err instanceof ApiError && err.status === 429) {
        setErrorMsg(t("bugRateLimit"));
      } else {
        setErrorMsg(t("trackErrorSub"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <View style={styles.successScreen}>
        <SunriseBackground style={{ flex: 1 }}>
          <SafeAreaView style={styles.successSafe}>
          <View style={styles.successCard}>
            <LinearGradient
              colors={gradients.button.colors}
              start={gradients.button.start}
              end={gradients.button.end}
              style={styles.successCircle}
            >
              <Svg width={32} height={32} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M5 13l4 4L19 7"
                  stroke={colors.white}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </LinearGradient>
            <Text style={styles.successTitle}>{t("bugSuccessTitle")}</Text>
            <Text style={[styles.successSub, { fontFamily: bodyFont }]}>
              {t("bugSuccessSub")}
            </Text>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
              style={styles.ctaShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.doneBtn}
              >
                <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                  {t("bugDoneBtn")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
          </SafeAreaView>
        </SunriseBackground>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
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
          <Text style={styles.headerTitle}>{t("bugTitle")}</Text>
          <Text style={[styles.headerSub, { fontFamily: bodyFont }]}>
            {t("bugSubtitle")}
          </Text>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                {errorMsg}
              </Text>
            </View>
          ) : null}

          <Text style={styles.label}>{t("bugLabel")}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t("bugPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            multiline
            textAlignVertical="top"
            style={[styles.textArea, { fontFamily: bodyFont }]}
          />

          <Text style={styles.label}>{t("bugAttachLabel")}</Text>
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
                accessibilityLabel={t("closeBtn")}
              >
                <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
                  <Path
                    d="M4 4L12 12M12 4L4 12"
                    stroke={colors.white}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
              <View style={styles.previewFooter}>
                <Text style={[styles.attachedText, { fontFamily: bodyFont }]}>
                  {t("bugAttached")}
                </Text>
                <Pressable onPress={handlePickImage} style={styles.changePill}>
                  <Text style={[styles.changeText, { fontFamily: bodyFont }]}>
                    {t("bugChange")}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable onPress={handlePickImage} style={styles.uploadBox}>
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M4 16l4.5-4.5a2 2 0 0 1 2.8 0L16 16m-2-2l1.5-1.5a2 2 0 0 1 2.8 0L20 14M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"
                  stroke={colors.deepNavy}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
              <Text style={[styles.uploadText, { fontFamily: bodyFont }]}>
                {t("bugAttachLabel")}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={submitting}
            style={[styles.ctaShadow, submitting && { opacity: 0.7 }]}
          >
            <LinearGradient
              colors={gradients.button.colors}
              start={gradients.button.start}
              end={gradients.button.end}
              style={styles.sendBtn}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                  {t("bugSendBtn")}
                </Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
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
  headerTitle: { ...typography.headline, color: colors.white },
  headerSub: { fontSize: 16, color: "rgba(255,255,255,0.92)" },
  sheet: {
    flex: 1,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: "hidden",
  },
  sheetContent: {
    padding: spacing.pageMargin,
    gap: 14,
    paddingBottom: spacing.xxl,
  },
  errorBox: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
  },
  errorText: { fontSize: 15, color: colors.error },
  label: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.deepNavy,
  },
  textArea: {
    minHeight: 136,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    backgroundColor: colors.softGrey,
    padding: spacing.md,
    fontSize: 16,
    color: colors.deepNavy,
  },
  uploadBox: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.borderRadio,
    backgroundColor: colors.softGrey,
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  uploadText: { fontSize: 15, color: colors.deepNavy },
  previewCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: "hidden",
    backgroundColor: colors.softGrey,
    position: "relative",
  },
  previewImage: { width: "100%", height: 170 },
  removeBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: "rgba(27, 20, 80, 0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.white,
  },
  attachedText: { fontSize: 15, color: colors.deepNavy },
  changePill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
  },
  changeText: { fontSize: 13, fontWeight: "700", color: colors.deepOrange },
  ctaShadow: { width: "100%", borderRadius: radii.pill, marginTop: 4, ...shadows.orangeGlow },
  sendBtn: { height: 58, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  doneBtn: { height: 56, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  ctaText: { fontSize: 16, fontWeight: "700", color: colors.white },
  successScreen: { flex: 1, backgroundColor: colors.deepOrange },
  successSafe: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.pageMargin,
  },
  successCard: {
    width: "100%",
    borderRadius: radii.sheet,
    backgroundColor: colors.white,
    padding: spacing.xl,
    alignItems: "center",
    gap: 12,
    ...shadows.sheet,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  successTitle: {
    ...typography.badgeTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  successSub: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 8,
  },
});
