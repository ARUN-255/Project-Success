import {
  GoogleSignin,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { studentGoogleLogin } from "@/api/auth";
import { ApiError } from "@/api/client";
import { saveSession } from "@/api/session";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradients,
  gradientTextShadow,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";
import { useSignupSession } from "@/utils/signupSession";

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { college, lookup, setSignedInName, clearLookup } = useSignupSession(); 

  const [loading, setLoading] = useState(false);
  const [errorCard, setErrorCard] = useState<{
    title: string;
    body: string;
    cta: string;
  } | null>(null);

  const completedRef = useRef(false);
  const googleScale = useRef(new Animated.Value(1)).current;
  const emailScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    });
  }, []);

  useEffect(() => {
    if (!completedRef.current && !lookup) {
      router.replace("/details");
    }
  }, [lookup, router]);

  const animate = (anim: Animated.Value, toValue: number) => {
    Animated.spring(anim, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const handleGoogleSignIn = async () => {
    if (!lookup || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorCard(null);
    setLoading(true);

    try {
      await GoogleSignin.hasPlayServices();
      await GoogleSignin.signOut().catch(() => {});
      const res = await GoogleSignin.signIn();
      const idToken = res.data?.idToken;
      if (!idToken) {
        setErrorCard({
          title: t("errGeneric"),
          body: "",
          cta: t("retryBtn"),
        });
        return;
      }

      const loginRes = await studentGoogleLogin(lookup.lookupToken, idToken);
      await saveSession(loginRes.token, {
        studentId: loginRes.studentId,
        name: loginRes.name,
        email: loginRes.email,
        regNo: lookup.regNo,
        collegeName: college?.name,
      });
      completedRef.current = true;
      setSignedInName(loginRes.name);
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace("/success");
    } catch (err: unknown) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === statusCodes.SIGN_IN_CANCELLED
      ) {
        return;
      }

      if (err instanceof ApiError) {
        if (err.status === 401) {
          clearLookup();
          router.replace("/details?expired=1");
          return;
        }
        if (err.status === 403) {
          const isDomainErr = /college email|@/i.test(err.message);
          setErrorCard(
            isDomainErr
              ? {
                  title: t("errWrongDomainTitle"),
                  body: t("errWrongDomainSub").replace(
                    "{domain}",
                    lookup.emailDomain
                  ),
                  cta: t("tryAnotherEmailBtn"),
                }
              : {
                  title: t("errGeneric"),
                  body: err.message,
                  cta: t("retryBtn"),
                }
          );
        } else if (err.status === 409) {
          const isDifferentEmail = /different email/i.test(err.message);
          setErrorCard(
            isDifferentEmail
              ? {
                  title: t("errGeneric"),
                  body: err.message,
                  cta: t("useAnotherEmailBtn"),
                }
              : {
                  title: t("errEmailLinkedTitle"),
                  body: t("errEmailLinkedSub"),
                  cta: t("useAnotherEmailBtn"),
                }
          );
        } else if (err.status === 503) {
          setErrorCard({
            title: t("errServiceUnavailable"),
            body: "",
            cta: t("retryBtn"),
          });
        } else if (err.status === 0) {
          setErrorCard({
            title: t("errNetwork"),
            body: "",
            cta: t("retryBtn"),
          });
        } else {
          setErrorCard({
            title: t("errGeneric"),
            body: "",
            cta: t("retryBtn"),
          });
        }
      } else {
        const nativeCode =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code ?? "")
            : "";
        const nativeMsg =
          err instanceof Error && err.message ? err.message : "";
        const detail = [nativeCode, nativeMsg].filter(Boolean).join(": ");
        setErrorCard({
          title: t("errGeneric"),
          body: detail,
          cta: t("retryBtn"),
        });
      }
    } finally {
      setLoading(false);
    }
  };

  if (!lookup) {
    return null;
  }

  return (
    <View style={styles.screen}>
      <SunriseBackground style={styles.hero}>
        <SafeAreaView edges={["top"]} style={styles.heroInner}>
          <View style={styles.topRow}>
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={t("goBackA11y")}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.backBtnPressed,
              ]}
            >
              <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M11.25 4.5L6.75 9L11.25 13.5"
                  stroke={colors.deepNavy}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>

            <View style={styles.progressRow} accessibilityLabel="Step 3 of 3">
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
              <View style={[styles.progressDot, styles.progressDotActive]} />
            </View>
          </View>

          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>{t("verifyEmailTitle")}</Text>
            <Text style={[styles.heroSub, { fontFamily: bodyFont }]}>
              {t("verifyEmailSubtitle")}
            </Text>
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.mainGroup}>
            <View style={styles.domainCard}>
              <View style={styles.domainIconCircle}>
                <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                  <Path
                    d="M10 2.5L4.167 5V9.583C4.167 13.458 6.658 17.075 10 18.083C13.342 17.075 15.833 13.458 15.833 9.583V5L10 2.5Z"
                    stroke={colors.deepOrange}
                    strokeWidth={1.8}
                    strokeLinejoin="round"
                  />
                  <Path
                    d="M7.5 10.2L9.2 11.9L12.7 8.4"
                    stroke={colors.deepOrange}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <Text style={[styles.domainText, { fontFamily: bodyFont }]}>
                {t("verifyDomainPrefix")}
                <Text style={styles.domainBold}>@{lookup.emailDomain}</Text>
                {t("verifyDomainSuffix")}
              </Text>
            </View>

            {errorCard ? (
              <View style={styles.errorCard} accessibilityRole="alert">
                <View style={styles.errorHeaderRow}>
                  <View style={styles.errorIconCircle}>
                    <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                      <Circle
                        cx={10}
                        cy={10}
                        r={7.5}
                        stroke={colors.error}
                        strokeWidth={1.8}
                      />
                      <Path
                        d="M10 6.5V10.5"
                        stroke={colors.error}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                      <Circle cx={10} cy={13.25} r={1} fill={colors.error} />
                    </Svg>
                  </View>
                  <View style={styles.errorTextWrap}>
                    <Text style={styles.errorTitle}>{errorCard.title}</Text>
                    {errorCard.body ? (
                      <Text style={[styles.errorBody, { fontFamily: bodyFont }]}>
                        {errorCard.body}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <Pressable
                  onPress={handleGoogleSignIn}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel={errorCard.cta}
                  style={styles.errorBtn}
                >
                  <Text style={[styles.errorBtnText, { fontFamily: bodyFont }]}>
                    {errorCard.cta}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.actionsGroup}>
              <Animated.View style={{ transform: [{ scale: googleScale }] }}>
                <Pressable
                  onPress={handleGoogleSignIn}
                  disabled={loading}
                  onPressIn={() => !loading && animate(googleScale, 0.98)}
                  onPressOut={() => animate(googleScale, 1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("continueGoogleBtn")}
                  accessibilityState={{ disabled: loading, busy: loading }}
                  style={[styles.googleBtn, loading && styles.btnDisabled]}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={colors.deepNavy} />
                  ) : (
                    <>
                      <Svg width={22} height={22} viewBox="0 0 24 24">
                        <Path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <Path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <Path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          fill="#FBBC05"
                        />
                        <Path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          fill="#EA4335"
                        />
                      </Svg>
                      <Text
                        style={[styles.googleText, { fontFamily: bodyFont }]}
                      >
                        {t("continueGoogleBtn")}
                      </Text>
                    </>
                  )}
                </Pressable>
              </Animated.View>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={[styles.dividerText, { fontFamily: bodyFont }]}>
                  {t("orDivider")}
                </Text>
                <View style={styles.dividerLine} />
              </View>

              <Animated.View style={{ transform: [{ scale: emailScale }] }}>
                <LinearGradient
                  colors={gradients.sunrise.colors}
                  locations={gradients.sunrise.locations}
                  start={gradients.sunrise.start}
                  end={gradients.sunrise.end}
                  style={styles.emailOutlineWrap}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/email");
                    }}
                    disabled={loading}
                    onPressIn={() => !loading && animate(emailScale, 0.98)}
                    onPressOut={() => animate(emailScale, 1)}
                    accessibilityRole="button"
                    accessibilityLabel={t("getEmailCodeBtn")}
                    style={styles.emailBtnInner}
                  >
                    <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                      <Rect
                        x={2.5}
                        y={4.5}
                        width={15}
                        height={11}
                        rx={2.5}
                        stroke={colors.deepOrange}
                        strokeWidth={1.8}
                      />
                      <Path
                        d="M3.5 6L10 10.75L16.5 6"
                        stroke={colors.deepOrange}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                    <Text
                      style={[styles.emailBtnText, { fontFamily: bodyFont }]}
                    >
                      {t("getEmailCodeBtn")}
                    </Text>
                  </Pressable>
                </LinearGradient>
              </Animated.View>
            </View>
          </View>

          <Text style={[styles.privacyText, { fontFamily: bodyFont }]}>
            {t("verifyPrivacyNote")}
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  hero: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl + spacing.md,
  },
  heroInner: {
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  backBtnPressed: {
    transform: [{ scale: 0.94 }],
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  progressDot: {
    width: 28,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  progressDotActive: {
    backgroundColor: colors.white,
  },
  heroTextWrap: {
    gap: spacing.xs,
  },
  heroTitle: {
    ...typography.headline,
    color: colors.white,
    ...gradientTextShadow,
  },
  heroSub: {
    ...typography.bodyLg,
    color: colors.white,
    ...gradientTextShadow,
  },
  sheet: {
    flex: 1,
    marginTop: -spacing.xl,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    ...shadows.sheet,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "space-between",
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
  },
  mainGroup: {
    gap: spacing.lg,
  },
  domainCard: {
    width: "100%",
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: "#FFF3E8",
    borderWidth: 1,
    borderColor: "#FFD8B8",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  domainIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  domainText: {
    flex: 1,
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  domainBold: {
    fontWeight: "700",
    color: colors.deepNavy,
  },
  errorCard: {
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: colors.errorBg,
    borderWidth: 1.5,
    borderColor: colors.errorBorder,
    gap: spacing.md,
  },
  errorHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  errorIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.errorGlow,
  },
  errorTextWrap: {
    flex: 1,
    gap: 4,
  },
  errorTitle: {
    ...typography.cardTitle,
    fontSize: 18,
    lineHeight: 22,
    color: colors.deepNavy,
  },
  errorBody: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  errorBtn: {
    height: 52,
    borderRadius: radii.card,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBtnText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  actionsGroup: {
    gap: spacing.md,
  },
  googleBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: spacing.lg,
    ...shadows.soft,
  },
  googleText: {
    ...typography.buttonLabel,
    color: colors.deepNavy,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderLight,
  },
  dividerText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  emailOutlineWrap: {
    borderRadius: radii.card,
    padding: 2,
  },
  emailBtnInner: {
    width: "100%",
    height: 56,
    borderRadius: radii.card - 2,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: spacing.lg,
  },
  emailBtnText: {
    ...typography.buttonLabel,
    color: colors.deepNavy,
  },
  privacyText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
});