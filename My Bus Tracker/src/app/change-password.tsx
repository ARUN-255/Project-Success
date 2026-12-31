import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { changeDriverPassword } from "@/api/auth";
import { ApiError, clearAuth } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

const DOB_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [dob, setDob] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => sub.remove();
    }, [])
  );

  const handleSubmit = async () => {
    setError(null);
    const cleanDob = dob.trim();
    if (!DOB_REGEX.test(cleanDob)) {
      setError(t("dobInvalid"));
      return;
    }
    if (!oldPassword) {
      setError(t("invalidCredentials"));
      return;
    }
    if (newPassword.length < 8) {
      setError(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("passwordMismatch"));
      return;
    }

    setSubmitting(true);
    try {
      await changeDriverPassword({
        dob: cleanDob,
        oldPassword,
        newPassword,
      });
      // Backend bumps tokenVersion on password change, so clear auth and re-login
      await clearAuth();
      router.replace({
        pathname: "/login",
        params: { notice: "password-changed" },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 0) {
          setError(t("noNetwork"));
        } else if (
          err.status === 429 &&
          err.message.toLowerCase().includes("account locked")
        ) {
          setError(t("accountLocked"));
        } else if (err.status === 429) {
          setError(t("tooManyAttempts"));
        } else if (err.message) {
          setError(err.message);
        } else {
          setError(t("genericError"));
        }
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
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SafeAreaView edges={["top"]} style={styles.header}>
            <Text style={styles.title}>{t("changePasswordTitle")}</Text>
            <Text style={[styles.subtitle, { fontFamily: bodyFont }]}>
              {t("changePasswordSubtitle")}
            </Text>
          </SafeAreaView>

          <View style={styles.sheet}>
            <View style={styles.sheetInner}>
              <DriverCard highlighted style={styles.card}>
                {error ? (
                  <View style={styles.errorBox}>
                    <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                      {error}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("dobLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={dob}
                    onChangeText={setDob}
                    placeholder={t("dobPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("oldPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={oldPassword}
                    onChangeText={setOldPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("newPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { fontFamily: bodyFont }]}>
                    {t("confirmPasswordLabel")}
                  </Text>
                  <TextInput
                    style={[styles.input, { fontFamily: bodyFont }]}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder={t("passwordPlaceholder")}
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry
                  />
                </View>

                <PrimaryButton
                  label={t("updatePasswordBtn")}
                  onPress={handleSubmit}
                  loading={submitting}
                />
              </DriverCard>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1 },
  header: {
    alignItems: "center",
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.xs,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.onBrand,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
    maxWidth: 360,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: { width: "100%", maxWidth: 420 },
  card: { gap: spacing.md },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  input: {
    minHeight: 50,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.textPrimary,
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    textAlign: "center",
  },
});
