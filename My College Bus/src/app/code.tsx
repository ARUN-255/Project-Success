import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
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
import Svg, { Circle, Path } from "react-native-svg";
import { sendStudentOtp, verifyStudentOtp } from "@/api/auth";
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

const CODE_LENGTH = 6;

export default function CodeScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const {
    college,
    lookup,
    email,
    setSignedInName,
    clearLookup,
  } = useSignupSession(); 

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [isRedBoxes, setIsRedBoxes] = useState(false);
  const [errorCard, setErrorCard] = useState<{
    title: string;
    body?: string;
    showResend?: boolean;
  } | null>(null);

  const completedRef = useRef(false);
  const inputRefs = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    if (!completedRef.current && (!lookup || !email)) {
      router.replace("/details");
    }
  }, [lookup, email, router]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const triggerShakeAndClear = () => {
    setIsRedBoxes(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 55, useNativeDriver: true }),
    ]).start(() => {
      setDigits(Array(CODE_LENGTH).fill(""));
      setFocusedIdx(0);
      inputRefs.current[0]?.focus();
    });
  };

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    setIsRedBoxes(false);
    setErrorCard(null);

    if (cleaned.length > 1) {
      const next = Array(CODE_LENGTH).fill("");
      for (let i = 0; i < Math.min(cleaned.length, CODE_LENGTH); i++) {
        next[i] = cleaned[i];
      }
      setDigits(next);
      const focusTarget = Math.min(cleaned.length, CODE_LENGTH - 1);
      setFocusedIdx(focusTarget);
      inputRefs.current[focusTarget]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);

    if (cleaned && index < CODE_LENGTH - 1) {
      setFocusedIdx(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      setFocusedIdx(index - 1);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const code = digits.join("");
  const isCodeComplete = code.length === CODE_LENGTH;

  const handleVerify = async () => {
    if (!lookup || !email || !isCodeComplete || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsRedBoxes(false);
    setErrorCard(null);
    setLoading(true);

    try {
      const loginRes = await verifyStudentOtp(lookup.lookupToken, email, code);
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
    } catch (err) {
      if (err instanceof ApiError) {
        if (
          err.status === 401 &&
          err.message.toLowerCase().includes("lookup")
        ) {
          clearLookup();
          router.replace("/details?expired=1");
          return;
        }
        if (err.status === 400 || err.status === 401) {
          triggerShakeAndClear();
          setErrorCard({
            title: t("errWrongCodeTitle"),
            body: t("errWrongCodeSub"),
            showResend: true,
          });
        } else if (err.status === 409) {
          setErrorCard({
            title: t("errEmailLinkedTitle"),
            body: t("errEmailLinkedSub"),
          });
        } else if (err.status === 503) {
          setErrorCard({ title: t("errServiceUnavailable") });
        } else if (err.status === 0) {
          setErrorCard({ title: t("errNetwork") });
        } else {
          setErrorCard({ title: t("errGeneric") });
        }
      } else {
        setErrorCard({ title: t("errGeneric") });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!lookup || !email || secondsLeft > 0 || resending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorCard(null);
    setIsRedBoxes(false);
    setResending(true);

    try {
      await sendStudentOtp(lookup.lookupToken, email);
      setSecondsLeft(30);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          clearLookup();
          router.replace("/details?expired=1");
          return;
        }
        if (err.status === 429) {
          const match = err.message.match(/(\d+)\s*seconds?/i);
          setErrorCard({
            title: match
              ? t("errWaitSeconds").replace("{seconds}", match[1])
              : t("errTooManyCodes"),
          });
        } else if (err.status === 503) {
          setErrorCard({ title: t("errServiceUnavailable") });
        } else if (err.status === 0) {
          setErrorCard({ title: t("errNetwork") });
        } else {
          setErrorCard({ title: t("errGeneric") });
        }
      } else {
        setErrorCard({ title: t("errGeneric") });
      }
    } finally {
      setResending(false);
    }
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  if (!lookup || !email) {
    return null;
  }

  const formattedCountdown = `0:${String(secondsLeft).padStart(2, "0")}`;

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
            <Text style={styles.heroTitle}>{t("codeTitle")}</Text>
            <Text style={[styles.heroSub, { fontFamily: bodyFont }]}>
              {t("codeSentTo")}
              <Text style={styles.heroEmailBold}>{email}</Text>
            </Text>
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView edges={["bottom"]} style={styles.sheet}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topGroup}>
              <Animated.View
                style={[
                  styles.boxesRow,
                  { transform: [{ translateX: shakeAnim }] },
                ]}
                accessibilityLabel={t("codeBoxGroupA11y")}
              >
                {digits.map((digit, idx) => {
                  const isFocused = focusedIdx === idx && !isRedBoxes;
                  const inputEl = (
                    <TextInput
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      value={digit}
                      onChangeText={(val) => handleDigitChange(idx, val)}
                      onKeyPress={({ nativeEvent }) =>
                        handleKeyPress(idx, nativeEvent.key)
                      }
                      onFocus={() => setFocusedIdx(idx)}
                      keyboardType="number-pad"
                      maxLength={CODE_LENGTH}
                      editable={!loading}
                      selectTextOnFocus
                      accessibilityLabel={`${t("codeBoxGroupA11y")} ${idx + 1}`}
                      style={[
                        styles.boxInput,
                        isRedBoxes && styles.boxInputError,
                      ]}
                    />
                  );

                  if (isRedBoxes) {
                    return (
                      <View key={idx} style={styles.boxError}>
                        {inputEl}
                      </View>
                    );
                  }

                  if (isFocused) {
                    return (
                      <View key={idx} style={styles.boxFocusedShadow}>
                        <LinearGradient
                          colors={gradients.sunrise.colors}
                          locations={gradients.sunrise.locations}
                          start={gradients.sunrise.start}
                          end={gradients.sunrise.end}
                          style={styles.boxGradientBorder}
                        >
                          <View style={styles.boxFocusedInner}>{inputEl}</View>
                        </LinearGradient>
                      </View>
                    );
                  }

                  return (
                    <View key={idx} style={styles.boxDefault}>
                      {inputEl}
                    </View>
                  );
                })}
              </Animated.View>

              {secondsLeft > 0 ? (
                <Text style={[styles.timerText, { fontFamily: bodyFont }]}>
                  {t("resendCountdownPrefix")}
                  {formattedCountdown}
                </Text>
              ) : (
                <Pressable
                  onPress={handleResend}
                  disabled={resending}
                  accessibilityRole="button"
                  accessibilityLabel={t("resendCodeBtn")}
                >
                  <Text style={[styles.resendLink, { fontFamily: bodyFont }]}>
                    {resending ? "..." : t("resendCodeBtn")}
                  </Text>
                </Pressable>
              )}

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
                          d="M10 6V10.25L12.5 11.75"
                          stroke={colors.error}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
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

                  {errorCard.showResend && secondsLeft === 0 ? (
                    <Pressable
                      onPress={handleResend}
                      disabled={resending}
                      accessibilityRole="button"
                      accessibilityLabel={t("resendCodeBtn")}
                      style={styles.errorBtn}
                    >
                      <Text style={[styles.errorBtnText, { fontFamily: bodyFont }]}>
                        {t("resendCodeBtn")}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={styles.footer}>
              <Animated.View
                style={[
                  styles.btnWrap,
                  { transform: [{ scale: btnScale }] },
                  (!isCodeComplete || loading) && styles.btnDisabled,
                ]}
              >
                <Pressable
                  onPress={handleVerify}
                  disabled={!isCodeComplete || loading}
                  onPressIn={() =>
                    isCodeComplete && !loading && animateBtn(0.97)
                  }
                  onPressOut={() => animateBtn(1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("verifyBtn")}
                  accessibilityState={{
                    disabled: !isCodeComplete || loading,
                    busy: loading,
                  }}
                  style={styles.verifyShadow}
                >
                  <LinearGradient
                    colors={gradients.button.colors}
                    start={gradients.button.start}
                    end={gradients.button.end}
                    style={styles.verifyBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text style={[styles.verifyText, { fontFamily: bodyFont }]}>
                        {t("verifyBtn")}
                      </Text>
                    )}
                  </LinearGradient>
                </Pressable>
              </Animated.View>

              <Pressable
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel={t("wrongEmailLink")}
                style={styles.wrongEmailBtn}
              >
                <Text style={[styles.wrongEmailText, { fontFamily: bodyFont }]}>
                  {t("wrongEmailLink")}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  flexOne: {
    flex: 1,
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
  heroEmailBold: {
    fontWeight: "700",
    color: colors.white,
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
  topGroup: {
    alignItems: "center",
    gap: spacing.lg,
  },
  boxesRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  boxDefault: {
    flex: 1,
    maxWidth: 52,
    height: 64,
    borderRadius: 16,
    backgroundColor: "#FFF3E8",
    borderWidth: 1,
    borderColor: "#FFD8B8",
    alignItems: "center",
    justifyContent: "center",
  },
  boxFocusedShadow: {
    flex: 1,
    maxWidth: 52,
    height: 64,
    borderRadius: 16,
    ...shadows.orangeGlow,
  },
  boxGradientBorder: {
    flex: 1,
    borderRadius: 16,
    padding: 2,
  },
  boxFocusedInner: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: "#FFF3E8",
    alignItems: "center",
    justifyContent: "center",
  },
  boxError: {
    flex: 1,
    maxWidth: 52,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.errorBg,
    borderWidth: 2,
    borderColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  boxInput: {
    width: "100%",
    height: "100%",
    textAlign: "center",
    fontFamily: fonts.headingExtraBold,
    fontSize: 24,
    color: colors.deepNavy,
  },
  boxInputError: {
    color: colors.error,
  },
  timerText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  resendLink: {
    ...typography.buttonLabel,
    color: colors.deepOrange,
  },
  errorCard: {
    width: "100%",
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
  footer: {
    alignItems: "center",
    gap: spacing.md,
  },
  btnWrap: {
    width: "100%",
  },
  btnDisabled: {
    opacity: 0.45,
  },
  verifyShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  verifyBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  verifyText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  wrongEmailBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  wrongEmailText: {
    ...typography.caption,
    color: colors.deepOrange,
  },
});