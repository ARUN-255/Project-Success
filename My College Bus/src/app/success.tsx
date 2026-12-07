import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { getMyRoutePref } from "@/api/routes";
import { getStudent } from "@/api/session";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradientTextShadow,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";
import { useSignupSession } from "@/utils/signupSession";

const CONFETTI_DOTS = [
  { top: 12, left: 40, size: 12, opacity: 0.9 },
  { top: 24, right: 32, size: 10, opacity: 0.8 },
  { top: 64, left: 8, size: 8, opacity: 0.75 },
  { top: 56, right: 12, size: 14, opacity: 0.85 },
  { bottom: 56, left: 16, size: 12, opacity: 0.85 },
  { bottom: 48, right: 16, size: 8, opacity: 0.75 },
  { bottom: 16, left: 48, size: 10, opacity: 0.8 },
  { bottom: 12, right: 48, size: 12, opacity: 0.9 },
  { top: 4, left: 100, size: 8, opacity: 0.7 },
] as const;

export default function SuccessScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { signedInName, clearAll } = useSignupSession();

  const [firstName, setFirstName] = useState(
    signedInName.trim().split(/\s+/)[0] ?? ""
  );
  const [checkingPref, setCheckingPref] = useState(false);

  const checkScale = useRef(new Animated.Value(0.4)).current;
  const confettiScale = useRef(new Animated.Value(0.3)).current;
  const confettiOpacity = useRef(new Animated.Value(0)).current;
  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    clearAll();
  }, []);

  useEffect(() => {
    if (!firstName) {
      getStudent().then((s) => {
        if (s?.name) {
          setFirstName(s.name.trim().split(/\s+/)[0] ?? "");
        }
      });
    }
  }, [firstName]);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Animated.parallel([
      Animated.spring(checkScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 14,
        bounciness: 10,
      }),
      Animated.spring(confettiScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 10,
        bounciness: 8,
      }),
      Animated.timing(confettiOpacity, {
        toValue: 1,
        duration: 380,
        useNativeDriver: true,
      }),
    ]).start();
  }, [checkScale, confettiScale, confettiOpacity]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      router.replace("/home");
      return true;
    });
    return () => sub.remove();
  }, [router]);

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const handleFindBus = async () => {
    if (checkingPref) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCheckingPref(true);
    try {
      const prefs = await getMyRoutePref();
      const hasPref = prefs.some((p) => p.routeId && p.stopId);
      router.replace(hasPref ? "/home" : "/route");
    } catch {
      router.replace("/home");
    } finally {
      setCheckingPref(false);
    }
  };

  return (
    <SunriseBackground style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topSpacer} />

        <View style={styles.centerGroup}>
          <View style={styles.emblemWrap}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: confettiOpacity,
                  transform: [{ scale: confettiScale }],
                },
              ]}
            >
              {CONFETTI_DOTS.map((dot, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.confettiDot,
                    {
                      width: dot.size,
                      height: dot.size,
                      borderRadius: dot.size / 2,
                      opacity: dot.opacity,
                      top: "top" in dot ? dot.top : undefined,
                      bottom: "bottom" in dot ? dot.bottom : undefined,
                      left: "left" in dot ? dot.left : undefined,
                      right: "right" in dot ? dot.right : undefined,
                    },
                  ]}
                />
              ))}
            </Animated.View>

            <Animated.View
              style={[
                styles.checkCircle,
                { transform: [{ scale: checkScale }] },
              ]}
            >
              <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
                <Path
                  d="M14 29L23.5 38.5L42 18.5"
                  stroke={colors.deepOrange}
                  strokeWidth={6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Animated.View>
          </View>

          <View style={styles.textGroup}>
            <Text style={styles.title}>{t("successTitle")}</Text>
            <Text style={[styles.welcome, { fontFamily: bodyFont }]}>
              {t("welcomePrefix")}
              {firstName}
            </Text>
          </View>
        </View>

        <Animated.View
          style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
        >
          <Pressable
            onPress={handleFindBus}
            disabled={checkingPref}
            onPressIn={() => !checkingPref && animateBtn(0.97)}
            onPressOut={() => animateBtn(1)}
            accessibilityRole="button"
            accessibilityLabel={t("findMyBusBtn")}
            accessibilityState={{ disabled: checkingPref, busy: checkingPref }}
            style={styles.findBtn}
          >
            {checkingPref ? (
              <ActivityIndicator size="small" color={colors.deepOrange} />
            ) : (
              <Text style={[styles.findText, { fontFamily: bodyFont }]}>
                {t("findMyBusBtn")}
              </Text>
            )}
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
  },
  topSpacer: {
    height: spacing.lg,
  },
  centerGroup: {
    alignItems: "center",
    gap: spacing.lg,
  },
  emblemWrap: {
    width: 208,
    height: 208,
    alignItems: "center",
    justifyContent: "center",
  },
  confettiDot: {
    position: "absolute",
    backgroundColor: colors.white,
  },
  checkCircle: {
    width: 124,
    height: 124,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.logo,
  },
  textGroup: {
    alignItems: "center",
    gap: spacing.xs,
  },
  title: {
    ...typography.display,
    color: colors.white,
    textAlign: "center",
    ...gradientTextShadow,
  },
  welcome: {
    ...typography.bodyLg,
    color: colors.white,
    textAlign: "center",
    ...gradientTextShadow,
  },
  btnWrap: {
    width: "100%",
  },
  findBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    ...shadows.logo,
  },
  findText: {
    ...typography.buttonLabel,
    fontWeight: "700",
    color: colors.deepOrange,
  },
});