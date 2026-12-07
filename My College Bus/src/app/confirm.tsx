import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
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

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "ST";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function ConfirmScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { lookup, clearLookup } = useSignupSession();

  const noScale = useRef(new Animated.Value(1)).current;
  const yesScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    if (!lookup) {
      router.replace("/details");
    }
  }, [lookup, router]);

  const handleGoBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    clearLookup();
    router.back();
  }, [clearLookup, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleGoBack();
      return true;
    });
    return () => sub.remove();
  }, [handleGoBack]);

  const animate = (anim: Animated.Value, toValue: number) => {
    Animated.spring(anim, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const handleConfirm = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/verify-email");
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
              onPress={handleGoBack}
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
            <Text style={styles.heroTitle}>{t("confirmTitle")}</Text>
            <Text style={[styles.heroSub, { fontFamily: bodyFont }]}>
              {t("confirmSubtitle")}
            </Text>
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.profileCard}>
            <View style={styles.avatarShadow}>
              <LinearGradient
                colors={gradients.sunrise.colors}
                locations={gradients.sunrise.locations}
                start={gradients.sunrise.start}
                end={gradients.sunrise.end}
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>
                  {getInitials(lookup.name)}
                </Text>
              </LinearGradient>
            </View>

            <View style={styles.identityWrap}>
              <Text style={styles.studentName}>{lookup.name}</Text>
              <Text style={[styles.regNo, { fontFamily: bodyFont }]}>
                {lookup.regNo}
              </Text>
            </View>

            <View style={styles.addressPill}>
              <Svg width={16} height={16} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M9 15.75C9 15.75 14.25 11.437 14.25 7.5C14.25 4.601 11.899 2.25 9 2.25C6.101 2.25 3.75 4.601 3.75 7.5C3.75 11.437 9 15.75 9 15.75Z"
                  stroke={colors.deepOrange}
                  strokeWidth={1.8}
                />
                <Circle cx={9} cy={7.5} r={2} fill={colors.deepOrange} />
              </Svg>
              <Text
                numberOfLines={2}
                style={[styles.addressText, { fontFamily: bodyFont }]}
              >
                {lookup.address?.trim() || t("addressNotListed")}
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.question}>{t("confirmQuestion")}</Text>

            <View style={styles.btnRow}>
              <Animated.View
                style={[styles.btnHalf, { transform: [{ scale: noScale }] }]}
              >
                <Pressable
                  onPress={handleGoBack}
                  onPressIn={() => animate(noScale, 0.97)}
                  onPressOut={() => animate(noScale, 1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("noGoBackBtn")}
                  style={styles.noBtn}
                >
                  <Text style={[styles.noBtnText, { fontFamily: bodyFont }]}>
                    {t("noGoBackBtn")}
                  </Text>
                </Pressable>
              </Animated.View>

              <Animated.View
                style={[styles.btnHalf, { transform: [{ scale: yesScale }] }]}
              >
                <Pressable
                  onPress={handleConfirm}
                  onPressIn={() => animate(yesScale, 0.97)}
                  onPressOut={() => animate(yesScale, 1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("yesThatsMeBtn")}
                  style={styles.yesShadow}
                >
                  <LinearGradient
                    colors={gradients.button.colors}
                    start={gradients.button.start}
                    end={gradients.button.end}
                    style={styles.yesBtn}
                  >
                    <Text style={[styles.yesBtnText, { fontFamily: bodyFont }]}>
                      {t("yesThatsMeBtn")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </Animated.View>
            </View>

            <Text style={[styles.nextNote, { fontFamily: bodyFont }]}>
              {t("confirmNextNote")}
            </Text>
          </View>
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
  profileCard: {
    width: "100%",
    padding: spacing.lg,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    gap: spacing.md,
    ...shadows.soft,
  },
  avatarShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 32,
    color: colors.white,
  },
  identityWrap: {
    alignItems: "center",
    gap: spacing.xs,
  },
  studentName: {
    ...typography.studentName,
    color: colors.deepNavy,
    textAlign: "center",
  },
  regNo: {
    ...typography.bodyLg,
    color: colors.deepNavy,
    textAlign: "center",
  },
  addressPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  addressText: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  footer: {
    alignItems: "center",
    gap: spacing.md,
  },
  question: {
    ...typography.cardTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  btnRow: {
    width: "100%",
    flexDirection: "row",
    gap: spacing.md,
  },
  btnHalf: {
    flex: 1,
  },
  noBtn: {
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  noBtnText: {
    ...typography.buttonLabel,
    color: colors.deepNavy,
  },
  yesShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  yesBtn: {
    height: 60,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  yesBtnText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  nextNote: {
    ...typography.caption,
    color: colors.deepNavy,
    textAlign: "center",
  },
});