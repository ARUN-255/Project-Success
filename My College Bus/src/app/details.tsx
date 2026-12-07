import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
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
import Svg, { Path, Rect } from "react-native-svg";
import { studentLookup } from "@/api/auth";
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

function formatDobMask(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} / ${digits.slice(2, 4)} / ${digits.slice(4)}`;
}

function parseDobToIso(
  masked: string
): { ok: true; iso: string } | { ok: false; reason: "invalid" | "future" } {
  const digits = masked.replace(/\D/g, "");
  if (digits.length !== 8) return { ok: false, reason: "invalid" };

  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));

  if (month < 1 || month > 12 || day < 1 || year < 1900) {
    return { ok: false, reason: "invalid" };
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { ok: false, reason: "invalid" };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (candidate.getTime() > today.getTime()) {
    return { ok: false, reason: "future" };
  }

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return { ok: true, iso: `${year}-${mm}-${dd}` };
}

export default function DetailsScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { college, setLookup } = useSignupSession();

  const [regNo, setRegNo] = useState("");
  const [dobText, setDobText] = useState("");
  const [focusedField, setFocusedField] = useState<"reg" | "dob" | null>(null);
  const [dobError, setDobError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const { expired } = useLocalSearchParams<{ expired?: string }>();

  useEffect(() => {
    if (expired === "1") {
        setGeneralError(t("errLookupExpired"));
    }
    }, [expired, t]);
  const [loading, setLoading] = useState(false);

  const dobRef = useRef<ComponentRef<typeof TextInput>>(null);
  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    if (!college) {
      router.replace("/college");
    }
  }, [college, router]);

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

  const handleFindMe = async () => {
    if (!college || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDobError(null);
    setGeneralError(null);

    const trimmedReg = regNo.trim();
    if (!trimmedReg) {
      setGeneralError(t("errEnterRegNo"));
      return;
    }

    const parsed = parseDobToIso(dobText);
    if (!parsed.ok) {
      setDobError(
        parsed.reason === "future" ? t("errFutureDob") : t("errInvalidDob")
      );
      return;
    }

    setLoading(true);
    try {
      const result = await studentLookup(college.id, trimmedReg, parsed.iso);
      setLookup(result);
      router.push("/confirm");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 400) {
          setDobError(t("errDobMismatch"));
        } else if (err.status === 404) {
          setGeneralError(t("errNotFound"));
        } else if (err.status === 403) {
          setGeneralError(t("errInactive"));
        } else if (err.status === 429) {
          setGeneralError(t("errTooManyTries"));
        } else if (err.status === 0) {
          setGeneralError(t("errNetwork"));
        } else {
          setGeneralError(t("errGeneric"));
        }
      } else {
        setGeneralError(t("errGeneric"));
      }
    } finally {
      setLoading(false);
    }
  };

  if (!college) {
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

            <View style={styles.progressRow} accessibilityLabel="Step 2 of 3">
              <View style={styles.progressDot} />
              <View style={[styles.progressDot, styles.progressDotActive]} />
              <View style={styles.progressDot} />
            </View>
          </View>

          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>{t("detailsTitle")}</Text>
            <Text style={[styles.heroSub, { fontFamily: bodyFont }]}>
              {t("detailsSubtitle")}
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
            <View style={styles.formGroup}>
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { fontFamily: bodyFont }]}>
                  {t("regNoLabel")}
                </Text>

                {focusedField === "reg" ? (
                  <View style={styles.focusedShadow}>
                    <LinearGradient
                      colors={gradients.sunrise.colors}
                      locations={gradients.sunrise.locations}
                      start={gradients.sunrise.start}
                      end={gradients.sunrise.end}
                      style={styles.gradientBorder}
                    >
                      <TextInput
                        value={regNo}
                        onChangeText={(val) => {
                          setRegNo(val);
                          if (generalError) setGeneralError(null);
                        }}
                        onFocus={() => setFocusedField("reg")}
                        onBlur={() => setFocusedField(null)}
                        placeholder={t("regNoPlaceholder")}
                        placeholderTextColor={colors.textSecondary}
                        accessibilityLabel={t("regNoLabel")}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="next"
                        onSubmitEditing={() => dobRef.current?.focus()}
                        editable={!loading}
                        style={[styles.inputInnerFocused, { fontFamily: bodyFont }]}
                      />
                    </LinearGradient>
                  </View>
                ) : (
                  <TextInput
                    value={regNo}
                    onChangeText={(val) => {
                      setRegNo(val);
                      if (generalError) setGeneralError(null);
                    }}
                    onFocus={() => setFocusedField("reg")}
                    onBlur={() => setFocusedField(null)}
                    placeholder={t("regNoPlaceholder")}
                    placeholderTextColor={colors.textSecondary}
                    accessibilityLabel={t("regNoLabel")}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => dobRef.current?.focus()}
                    editable={!loading}
                    style={[styles.inputDefault, { fontFamily: bodyFont }]}
                  />
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { fontFamily: bodyFont }]}>
                  {t("dobLabel")}
                </Text>

                {dobError ? (
                  <View style={styles.inputErrorWrap}>
                    <TextInput
                      ref={dobRef}
                      value={dobText}
                      onChangeText={(val) => {
                        setDobText(formatDobMask(val));
                        setDobError(null);
                      }}
                      onFocus={() => setFocusedField("dob")}
                      onBlur={() => setFocusedField(null)}
                      placeholder={t("dobPlaceholder")}
                      placeholderTextColor={colors.textSecondary}
                      accessibilityLabel={t("dobLabel")}
                      keyboardType="number-pad"
                      maxLength={14}
                      returnKeyType="done"
                      onSubmitEditing={handleFindMe}
                      editable={!loading}
                      style={[styles.inputErrorText, { fontFamily: bodyFont }]}
                    />
                    <View style={styles.calendarIcon} pointerEvents="none">
                      <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                        <Rect
                          x={3}
                          y={4.5}
                          width={14}
                          height={12.5}
                          rx={3}
                          stroke={colors.error}
                          strokeWidth={1.8}
                        />
                        <Path
                          d="M3 8.5H17"
                          stroke={colors.error}
                          strokeWidth={1.8}
                        />
                        <Path
                          d="M6.5 2.5V5.5M13.5 2.5V5.5"
                          stroke={colors.error}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      </Svg>
                    </View>
                  </View>
                ) : focusedField === "dob" ? (
                  <View style={styles.focusedShadow}>
                    <LinearGradient
                      colors={gradients.sunrise.colors}
                      locations={gradients.sunrise.locations}
                      start={gradients.sunrise.start}
                      end={gradients.sunrise.end}
                      style={styles.gradientBorder}
                    >
                      <View style={styles.dobFocusedInner}>
                        <TextInput
                          ref={dobRef}
                          value={dobText}
                          onChangeText={(val) => setDobText(formatDobMask(val))}
                          onFocus={() => setFocusedField("dob")}
                          onBlur={() => setFocusedField(null)}
                          placeholder={t("dobPlaceholder")}
                          placeholderTextColor={colors.textSecondary}
                          accessibilityLabel={t("dobLabel")}
                          keyboardType="number-pad"
                          maxLength={14}
                          returnKeyType="done"
                          onSubmitEditing={handleFindMe}
                          editable={!loading}
                          style={[styles.dobInputFlex, { fontFamily: bodyFont }]}
                        />
                        <View style={styles.calendarIcon} pointerEvents="none">
                          <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                            <Rect
                              x={3}
                              y={4.5}
                              width={14}
                              height={12.5}
                              rx={3}
                              stroke={colors.deepNavy}
                              strokeWidth={1.8}
                            />
                            <Path
                              d="M3 8.5H17"
                              stroke={colors.deepNavy}
                              strokeWidth={1.8}
                            />
                            <Path
                              d="M6.5 2.5V5.5M13.5 2.5V5.5"
                              stroke={colors.deepNavy}
                              strokeWidth={1.8}
                              strokeLinecap="round"
                            />
                          </Svg>
                        </View>
                      </View>
                    </LinearGradient>
                  </View>
                ) : (
                  <View style={styles.dobDefaultWrap}>
                    <TextInput
                      ref={dobRef}
                      value={dobText}
                      onChangeText={(val) => setDobText(formatDobMask(val))}
                      onFocus={() => setFocusedField("dob")}
                      onBlur={() => setFocusedField(null)}
                      placeholder={t("dobPlaceholder")}
                      placeholderTextColor={colors.textSecondary}
                      accessibilityLabel={t("dobLabel")}
                      keyboardType="number-pad"
                      maxLength={14}
                      returnKeyType="done"
                      onSubmitEditing={handleFindMe}
                      editable={!loading}
                      style={[styles.dobInputFlex, { fontFamily: bodyFont }]}
                    />
                    <View style={styles.calendarIcon} pointerEvents="none">
                      <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                        <Rect
                          x={3}
                          y={4.5}
                          width={14}
                          height={12.5}
                          rx={3}
                          stroke={colors.deepNavy}
                          strokeWidth={1.8}
                        />
                        <Path
                          d="M3 8.5H17"
                          stroke={colors.deepNavy}
                          strokeWidth={1.8}
                        />
                        <Path
                          d="M6.5 2.5V5.5M13.5 2.5V5.5"
                          stroke={colors.deepNavy}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      </Svg>
                    </View>
                  </View>
                )}

                {dobError ? (
                  <Text style={[styles.dobErrorText, { fontFamily: bodyFont }]}>
                    {dobError}
                  </Text>
                ) : null}
              </View>

              <View style={styles.lockRow}>
                <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                  <Rect
                    x={3.75}
                    y={8.25}
                    width={10.5}
                    height={7.5}
                    rx={2.25}
                    stroke={colors.deepNavy}
                    strokeWidth={1.75}
                  />
                  <Path
                    d="M6 8.25V5.625C6 3.968 7.343 2.625 9 2.625C10.657 2.625 12 3.968 12 5.625V8.25"
                    stroke={colors.deepNavy}
                    strokeWidth={1.75}
                    strokeLinecap="round"
                  />
                </Svg>
                <Text style={[styles.lockText, { fontFamily: bodyFont }]}>
                  {t("detailsPrivacyNote")}
                </Text>
              </View>

              {generalError ? (
                <View style={styles.errorBanner} accessibilityRole="alert">
                  <Text style={[styles.errorBannerText, { fontFamily: bodyFont }]}>
                    {generalError}
                  </Text>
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
                  onPress={handleFindMe}
                  disabled={loading}
                  onPressIn={() => !loading && animateBtn(0.97)}
                  onPressOut={() => animateBtn(1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("findMeBtn")}
                  accessibilityState={{ disabled: loading, busy: loading }}
                  style={styles.findShadow}
                >
                  <LinearGradient
                    colors={gradients.button.colors}
                    start={gradients.button.start}
                    end={gradients.button.end}
                    style={styles.findBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <>
                        <Text style={[styles.findText, { fontFamily: bodyFont }]}>
                          {t("findMeBtn")}
                        </Text>
                        <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                          <Path
                            d="M3.75 9H14.25M14.25 9L9.75 4.5M14.25 9L9.75 13.5"
                            stroke={colors.white}
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </>
                    )}
                  </LinearGradient>
                </Pressable>
              </Animated.View>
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
  dobFocusedInner: {
    height: 56,
    borderRadius: radii.card - 2,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
  },
  dobDefaultWrap: {
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    ...shadows.soft,
  },
  dobInputFlex: {
    flex: 1,
    height: "100%",
    fontSize: 15,
    color: colors.deepNavy,
  },
  calendarIcon: {
    marginLeft: spacing.sm,
  },
  inputErrorWrap: {
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.error,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    ...shadows.errorGlow,
  },
  inputErrorText: {
    flex: 1,
    height: "100%",
    fontSize: 15,
    color: colors.deepNavy,
  },
  dobErrorText: {
    ...typography.bodyMd,
    color: colors.error,
  },
  lockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  lockText: {
    ...typography.caption,
    color: colors.deepNavy,
    flex: 1,
  },
  errorBanner: {
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.errorBg,
    borderWidth: 1.5,
    borderColor: colors.errorBorder,
  },
  errorBannerText: {
    ...typography.bodyMd,
    color: colors.error,
  },
  footer: {
    paddingTop: spacing.sm,
  },
  btnWrap: {
    width: "100%",
  },
  btnDisabled: {
    opacity: 0.75,
  },
  findShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  findBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  findText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
});