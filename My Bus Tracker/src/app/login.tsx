import {
  GoogleSignin,
  isCancelledResponse,
} from "@react-native-google-signin/google-signin";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginDriverGoogle, loginDriverPassword } from "@/api/auth";
import { ApiError } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { GoogleButton } from "@/components/GoogleButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
const LEGAL_BASE_URL =
  process.env.EXPO_PUBLIC_WEB_URL ?? "https://project-success-1.pages.dev";

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ notice?: string }>();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [mode, setMode] = useState<"google" | "password">("google");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingPassword, setLoadingPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (GOOGLE_WEB_CLIENT_ID) {
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
      });
    }
  }, []);

  const routeAfterLogin = (mustChangePassword: boolean) => {
    if (mustChangePassword) {
      router.replace("/change-password");
    } else {
      router.replace("/permissions");
    }
  };

  const handleApiError = (err: unknown, isPasswordFlow = false) => {
    if (err instanceof ApiError) {
      if (err.status === 404) {
        if (isPasswordFlow) {
          setError(err.message || t("idNotRegistered"));
        } else {
          router.push({ pathname: "/error", params: { type: "not-registered" } });
        }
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
        if (err.message.toLowerCase().includes("account locked")) {
          setError(t("accountLocked"));
        } else {
          setError(t("tooManyAttempts"));
        }
        return;
      }
      if (err.status === 400 || err.status === 401) {
        setError(isPasswordFlow ? t("invalidCredentials") : (err.message || t("googleFailed")));
        return;
      }
    }
    setError(t("genericError"));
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
      const res = await loginDriverGoogle(idToken);
      routeAfterLogin(Boolean(res.mustChangePassword));
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, false);
      } else {
        setError(t("googleFailed"));
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handlePasswordLogin = async () => {
    setError(null);
    if (!loginId.trim() || !password) {
      setError(t("invalidCredentials"));
      return;
    }
    setLoadingPassword(true);
    try {
      const res = await loginDriverPassword(loginId, password);
      routeAfterLogin(Boolean(res.mustChangePassword));
    } catch (err) {
      handleApiError(err, true);
    } finally {
      setLoadingPassword(false);
    }
  };

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SafeAreaView edges={["top"]} style={styles.header}>
          <View style={styles.logoCard}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.welcomeText}
          >
            {t("welcome")}
          </Text>
        </SafeAreaView>

        <View style={styles.sheet}>
          <View style={styles.sheetInner}>
            <DriverCard highlighted style={styles.loginCard}>
              <Text
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={styles.title}
              >
                {t("driverLogin")}
              </Text>

              <View style={styles.tabRow}>
                <Pressable
                  onPress={() => {
                    setMode("google");
                    setError(null);
                  }}
                  style={[styles.tab, mode === "google" && styles.tabActive]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { fontFamily: bodyFont },
                      mode === "google" && styles.tabTextActive,
                    ]}
                  >
                    {t("tabGoogle")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setMode("password");
                    setError(null);
                  }}
                  style={[styles.tab, mode === "password" && styles.tabActive]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { fontFamily: bodyFont },
                      mode === "password" && styles.tabTextActive,
                    ]}
                  >
                    {t("tabLoginId")}
                  </Text>
                </Pressable>
              </View>

              {params.notice === "password-changed" && !error ? (
                <View style={styles.noticeBox}>
                  <Text style={[styles.noticeText, { fontFamily: bodyFont }]}>
                    {t("passwordChangedMsg")}
                  </Text>
                </View>
              ) : null}

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                    {error}
                  </Text>
                </View>
              ) : null}

              {mode === "google" ? (
                <GoogleButton
                  label={t("continueWithGoogle")}
                  onPress={handleGoogleLogin}
                  loading={loadingGoogle}
                />
              ) : (
                <View style={styles.form}>
                  <View style={styles.field}>
                    <Text style={[styles.label, { fontFamily: bodyFont }]}>
                      {t("loginIdLabel")}
                    </Text>
                    <TextInput
                      style={[styles.input, { fontFamily: bodyFont }]}
                      value={loginId}
                      onChangeText={setLoginId}
                      placeholder={t("loginIdPlaceholder")}
                      placeholderTextColor={colors.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={[styles.label, { fontFamily: bodyFont }]}>
                      {t("passwordLabel")}
                    </Text>
                    <TextInput
                      style={[styles.input, { fontFamily: bodyFont }]}
                      value={password}
                      onChangeText={setPassword}
                      placeholder={t("passwordPlaceholder")}
                      placeholderTextColor={colors.textMuted}
                      secureTextEntry
                    />
                  </View>
                  <PrimaryButton
                    label={t("signInBtn")}
                    onPress={handlePasswordLogin}
                    loading={loadingPassword}
                  />
                </View>
              )}
            </DriverCard>

            <Text style={[styles.footerText, { fontFamily: bodyFont }]}>
              <Text
                style={{ color: "#1A73E8", fontWeight: "600" }}
                onPress={() =>
                  Alert.alert(
                    "Not registered?",
                    "Ask your college transport office admin to add your driver profile with your Google email or issue a Login ID & temporary password."
                  )
                }
              >
                Not registered?
              </Text>
              {" Contact transport office"}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 12, paddingVertical: 12 }}>
          <Pressable onPress={() => Linking.openURL(`${LEGAL_BASE_URL}/privacy`)}>
            <Text style={{ fontSize: 14, color: colors.textSecondary, textDecorationLine: "underline" }}>Privacy Policy</Text>
          </Pressable>
          <Text style={{ fontSize: 14, color: colors.textSecondary }}>•</Text>
          <Pressable onPress={() => Linking.openURL(`${LEGAL_BASE_URL}/terms`)}>
            <Text style={{ fontSize: 14, color: colors.textSecondary, textDecorationLine: "underline" }}>Terms of Service</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1 },
  header: {
    alignItems: "center",
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.pageMargin,
  },
  logoCard: {
    width: 108,
    height: 108,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    padding: 8,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.md,
    ...shadows.sunrise,
  },
  logo: { width: "100%", height: "100%", borderRadius: radius.md },
  welcomeText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 32,
    lineHeight: 40,
    color: colors.onBrand,
    textAlign: "center",
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "space-between",
    gap: spacing.lg,
  },
  loginCard: { gap: spacing.md },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.textPrimary,
    textAlign: "center",
  },
  tabRow: {
    flexDirection: "row",
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.sm,
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: colors.sunriseStart,
  },
  tabText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.onBrand,
  },
  form: { gap: spacing.md },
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
  noticeBox: {
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.success,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
    textAlign: "center",
  },
  footerText: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
    textAlign: "center",
    paddingBottom: spacing.sm,
  },
});
