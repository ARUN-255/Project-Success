import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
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
import { sendStudentOtp } from "@/api/auth";
import { ApiError } from "@/api/client";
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

export default function EmailScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { lookup, email: savedEmail, setEmail, clearLookup } = useSignupSession();

  const [emailInput, setEmailInput] = useState(savedEmail);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorCard, setErrorCard] = useState<{
    title: string;
    body?: string;
  } | null>(null);

  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    if (!lookup) {
      router.replace("/details");
    }
  }, [lookup, router]);

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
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

  const handleSendCode = async () => {
    if (!lookup || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorCard(null);

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorCard({ title: t("errEnterEmail") });
      return;
    }

    const expectedSuffix = `@${lookup.emailDomain.toLowerCase()}`;
    if (!cleanEmail.endsWith(expectedSuffix) || cleanEmail.length <= expectedSuffix.length) {
      setErrorCard({
        title: t("errWrongDomainTitle"),
        body: t("errWrongDomainSub").replace("{domain}", lookup.emailDomain),
      });
      return;
    }

    setLoading(true);
    try {
      await sendStudentOtp(lookup.lookupToken, cleanEmail);
      setEmail(cleanEmail);
      router.push("/code");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          clearLookup();
          router.replace("/details?expired=1");
          return;
        }
        if (err.status === 403) {
          setErrorCard({
            title: t("errWrongDomainTitle"),
            body: t("errWrongDomainSub").replace("{domain}", lookup.emailDomain),
          });
        } else if (err.status === 409) {
          setErrorCard({
            title: t("errEmailLinkedTitle"),
            body: t("errEmailLinkedSub"),
          });
        } else if (err.status === 429) {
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
            <Text style={styles.heroTitle}>{t("emailTitle")}</Text>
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
            <View style={styles.formGroup}>
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { fontFamily: bodyFont }]}>
                  {t("collegeEmailLabel")}
                </Text>

                {errorCard ? (
                  <TextInput
                    value={emailInput}
                    onChangeText={(val) => {
                      setEmailInput(val);
                      setErrorCard(null);
                    }}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={`name@${lookup.emailDomain}`}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t("collegeEmailLabel")}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    returnKeyType="done"
                    onSubmitEditing={handleSendCode}
                    editable={!loading}
                    style={[styles.inputError, { fontFamily: bodyFont }]}
                  />
                ) : focused ? (
                  <View style={styles.focusedShadow}>
                    <LinearGradient
                      colors={gradients.sunrise.colors}
                      locations={gradients.sunrise.locations}
                      start={gradients.sunrise.start}
                      end={gradients.sunrise.end}
                      style={styles.gradientBorder}
                    >
                      <TextInput
                        value={emailInput}
                        onChangeText={setEmailInput}
                        onFocus={() => setFocused(true)}
                        onBlur={() => setFocused(false)}
                        placeholder={`name@${lookup.emailDomain}`}
                        placeholderTextColor={colors.textSecondary}
                        accessibilityLabel={t("collegeEmailLabel")}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        returnKeyType="done"
                        onSubmitEditing={handleSendCode}
                        editable={!loading}
                        style={[styles.inputInnerFocused, { fontFamily: bodyFont }]}
                      />
                    </LinearGradient>
                  </View>
                ) : (
                  <TextInput
                    value={emailInput}
                    onChangeText={setEmailInput}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={`name@${lookup.emailDomain}`}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t("collegeEmailLabel")}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    returnKeyType="done"
                    onSubmitEditing={handleSendCode}
                    editable={!loading}
                    style={[styles.inputDefault, { fontFamily: bodyFont }]}
                  />
                )}

                <Text style={[styles.hintText, { fontFamily: bodyFont }]}>
                  {t("emailMustEndWith")}
                  <Text style={styles.hintBold}>@{lookup.emailDomain}</Text>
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
                </View>
              ) : null}
            </View>

            <View style={styles.footer}>
              <Animated.View
                style={[
                  styles.btnWrap,
                  { transform: [{ scale: btnScale }] },
                  loading && styles.btnDisabled,
                ]}
              >
                <Pressable
                  onPress={handleSendCode}
                  disabled={loading}
                  onPressIn={() => !loading && animateBtn(0.97)}
                  onPressOut={() => animateBtn(1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("sendCodeBtn")}
                  accessibilityState={{ disabled: loading, busy: loading }}
                  style={styles.sendShadow}
                >
                  <LinearGradient
                    colors={gradients.button.colors}
                    start={gradients.button.start}
                    end={gradients.button.end}
                    style={styles.sendBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text style={[styles.sendText, { fontFamily: bodyFont }]}>
                        {t("sendCodeBtn")}
                      </Text>
                    )}
                  </LinearGradient>
                </Pressable>
              </Animated.View>

              <Text style={[styles.expiryNote, { fontFamily: bodyFont }]}>
                {t("emailExpiryNote")}
              </Text>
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
  formGroup: {
    gap: spacing.lg,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  label: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  focusedShadow: {
    borderRadius: radii.card,
    backgroundColor: colors.white,
    ...shadows.orangeGlow,
  },
  gradientBorder: {
    borderRadius: radii.card,
    padding: 2,
  },
  inputInnerFocused: {
    height: 56,
    borderRadius: radii.card - 2,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.deepNavy,
  },
  inputDefault: {
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.deepNavy,
    ...shadows.soft,
  },
  inputError: {
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.error,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.deepNavy,
    ...shadows.errorGlow,
  },
  hintText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
  },
  hintBold: {
    fontWeight: "700",
    color: colors.deepNavy,
  },
  errorCard: {
    padding: spacing.md,
    borderRadius: radii.card,
    backgroundColor: colors.errorBg,
    borderWidth: 1.5,
    borderColor: colors.errorBorder,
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
  footer: {
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  btnWrap: {
    width: "100%",
  },
  btnDisabled: {
    opacity: 0.75,
  },
  sendShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  sendBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  sendText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  expiryNote: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
});