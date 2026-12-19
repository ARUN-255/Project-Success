import {
  GoogleSignin,
  isCancelledResponse,
} from "@react-native-google-signin/google-signin";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginDriverGoogle } from "@/api/auth";
import { ApiError } from "@/api/client";
import { DriverCard } from "@/components/DriverCard";
import { GoogleButton } from "@/components/GoogleButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";

const LEGAL_BASE_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://project-success-1.pages.dev";

export default function LoginScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <SunriseBackground>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        bounces={false}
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

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                    {error}
                  </Text>
                </View>
              ) : null}

              <GoogleButton
                label={t("continueWithGoogle")}
                onPress={handleGoogleLogin}
                loading={loadingGoogle}
              />
            </DriverCard>

            <Text style={[styles.footerText, { fontFamily: bodyFont }]}>
              {t("notRegisteredFooter")}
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
  scrollContent: {
    flexGrow: 1,
  },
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
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.md,
  },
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
  loginCard: {
    gap: spacing.lg,
  },
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.textPrimary,
    textAlign: "center",
  },
  errorBox: {
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.onErrorContainer,
    fontSize: 17,
    lineHeight: 24,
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
