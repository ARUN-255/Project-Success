import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  GoogleSignin,
  isCancelledResponse,
} from "@react-native-google-signin/google-signin";
import { useRouter } from "expo-router";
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
import { loginDriverGoogle, sendDriverOtp, verifyDriverOtp } from "@/api/auth";
import { ApiError } from "@/api/client";
import { GoogleButton } from "@/components/GoogleButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useLanguage();

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [loadingOtp, setLoadingOtp] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otpInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (GOOGLE_WEB_CLIENT_ID) {
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
      });
    }
  }, []);

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 404) {
        router.push({ pathname: "/error", params: { type: "not-registered" } });
        return;
      }
      if (err.status === 403) {
        router.push({ pathname: "/error", params: { type: "disabled" } });
        return;
      }
      if (err.status === 0) {
        setError(t("noNetwork"));
        return;
      }
      if (err.status === 429) {
        setError(t("tooManyAttempts"));
        return;
      }
      if (err.status === 400) {
        setError(t("invalidOtp"));
        return;
      }
    }
    setError(t("genericError"));
  };

  const handleSendOtp = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes("@") || !trimmed.includes(".")) {
      setError(t("invalidEmail"));
      return;
    }
    setError(null);
    setLoadingOtp(true);
    try {
      await sendDriverOtp(trimmed);
      setStep("otp");
      setTimeout(() => otpInputRef.current?.focus(), 150);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length !== 6) {
      setError(t("invalidOtp"));
      return;
    }
    setError(null);
    setLoadingOtp(true);
    try {
      await verifyDriverOtp(email.trim().toLowerCase(), otp.trim());
      router.replace("/permissions");
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingOtp(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setLoadingGoogle(true);
    try {
      await GoogleSignin.hasPlayServices();
      await GoogleSignin.signOut().catch(() => {});
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) {
        return;
      }
      const idToken = response.data?.idToken;
      if (!idToken) {
        setError(t("googleFailed"));
        return;
      }
      await loginDriverGoogle(idToken);
      router.replace("/permissions");
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err);
      } else {
        setError(t("googleFailed"));
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <View style={styles.header}>
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.welcomeText}>{t("welcome")}</Text>
        </View>

        <View style={styles.sheet}>
          <View style={styles.sheetInner}>
            <Text style={styles.title}>{t("driverLogin")}</Text>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {step === "email" ? (
              <View style={styles.form}>
                <Text style={styles.label}>{t("emailLabel")}</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder={t("emailPlaceholder")}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.helperText}>{t("otpHelper")}</Text>

                <PrimaryButton
                  label={t("sendOtp")}
                  onPress={handleSendOtp}
                  loading={loadingOtp}
                  disabled={loadingGoogle}
                />

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>{t("or")}</Text>
                  <View style={styles.dividerLine} />
                </View>

                <GoogleButton
                  label={t("continueWithGoogle")}
                  onPress={handleGoogleLogin}
                  loading={loadingGoogle}
                  disabled={loadingOtp}
                />
              </View>
            ) : (
              <View style={styles.form}>
                <Text style={styles.otpHeading}>{t("otpHeading")}</Text>
                <Text style={styles.otpInfo}>
                  {t("otpSentTo")} {email.trim()}
                </Text>

                <Pressable
                  style={styles.otpBoxesRow}
                  onPress={() => otpInputRef.current?.focus()}
                >
                  {[0, 1, 2, 3, 4, 5].map((index) => {
                    const digit = otp[index] ?? "";
                    const isFilled = digit.length > 0;
                    const isActive = index === otp.length;
                    return (
                      <View
                        key={index}
                        style={[
                          styles.otpBox,
                          (isFilled || isActive) && styles.otpBoxGold,
                        ]}
                      >
                        <Text style={styles.otpBoxText}>{digit}</Text>
                      </View>
                    );
                  })}
                </Pressable>

                <TextInput
                  ref={otpInputRef}
                  value={otp}
                  onChangeText={(text) => setOtp(text.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.hiddenOtpInput}
                />

                <PrimaryButton
                  label={t("verifyAndLogin")}
                  onPress={handleVerifyOtp}
                  loading={loadingOtp}
                />

                <View style={styles.otpLinks}>
                  <Pressable
                    onPress={() => {
                      setError(null);
                      setOtp("");
                      setStep("email");
                    }}
                  >
                    <Text style={styles.linkText}>{t("changeEmail")}</Text>
                  </Pressable>

                  <Pressable onPress={handleSendOtp}>
                    <Text style={styles.linkText}>{t("resendOtp")}</Text>
                  </Pressable>
                </View>
              </View>
            )}

            <Text style={styles.footerText}>{t("notRegisteredFooter")}</Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    alignItems: "center",
    paddingTop: 44,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logo: {
    width: 100,
    height: 100,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  welcomeText: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    alignItems: "center",
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "space-between",
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.md,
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
  form: {
    width: "100%",
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  input: {
    width: "100%",
    height: buttonMetrics.inputHeight,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontSize: 17,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  helperText: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: spacing.md,
    gap: spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: "600",
  },
  otpHeading: {
    ...typography.subtitle,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  otpInfo: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.lg,
  },
  otpBoxesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: spacing.lg,
  },
  otpBox: {
    flex: 1,
    height: 56,
    borderWidth: 2,
    borderColor: colors.textPrimary,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  otpBoxGold: {
    borderColor: colors.brand,
    backgroundColor: "#FFFBEB",
  },
  otpBoxText: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  hiddenOtpInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
  },
  otpLinks: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  linkText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
    textDecorationLine: "underline",
  },
  footerText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});