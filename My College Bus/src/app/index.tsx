import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import {
  Animated,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { getMyRoutePref } from "@/api/routes";
import { getToken } from "@/api/session";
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

export default function SplashScreen() {
  const router = useRouter();
  const { lang, isLoaded, hasSavedLanguage, t } = useLanguage();
  const { height } = useWindowDimensions();

  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 1400,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!hasSavedLanguage) {
        router.replace("/language");
        return;
      }
      const token = await getToken();
      if (cancelled) return;
      if (!token) {
        router.replace("/college");
        return;
      }
      try {
        const prefs = await getMyRoutePref();
        if (cancelled) return;
        const hasPref = prefs.some((p) => p.routeId && p.stopId);
        router.replace(hasPref ? "/home" : "/route");
      } catch {
        if (!cancelled) {
          router.replace("/home");
        }
      }
    }, 2000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isLoaded, hasSavedLanguage, router]);

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.1],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.65, 0.15, 0],
  });

  const logoTop = Math.max(height * 0.42 - 80, 170);

  return (
    <SunriseBackground style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.title}>{t("appName")}</Text>
          <Text
            style={[
              styles.tagline,
              { fontFamily: lang === "ta" ? fonts.bodyTa : fonts.bodyEn },
            ]}
          >
            {t("splashTagline")}
          </Text>
        </View>

        <View style={[styles.logoCenterWrap, { top: logoTop }]}>
          <Svg
            width={220}
            height={220}
            viewBox="0 0 220 220"
            style={styles.logoGlow}
            pointerEvents="none"
          >
            <Defs>
              <RadialGradient id="logoBlueGlow" cx="50%" cy="50%" r="50%">
                <Stop
                  offset="0%"
                  stopColor={colors.electricBlue}
                  stopOpacity="0.25"
                />
                <Stop
                  offset="70%"
                  stopColor={colors.electricBlue}
                  stopOpacity="0"
                />
              </RadialGradient>
            </Defs>
            <Circle cx="110" cy="110" r="110" fill="url(#logoBlueGlow)" />
          </Svg>

          <View style={styles.logoBox}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.livePill}>
            <View style={styles.dotWrap}>
              <Animated.View
                style={[
                  styles.dotPulse,
                  {
                    transform: [{ scale: pulseScale }],
                    opacity: pulseOpacity,
                  },
                ]}
              />
              <View style={styles.dotCore} />
            </View>
            <Text
              style={[
                styles.liveText,
                { fontFamily: lang === "ta" ? fonts.bodyTa : fonts.bodyEn },
              ]}
            >
              {t("liveNow")}
            </Text>
          </View>
        </View>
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
  header: {
    alignItems: "center",
    gap: spacing.sm,
    zIndex: 2,
  },
  title: {
    ...typography.display,
    color: colors.white,
    textAlign: "center",
    ...gradientTextShadow,
  },
  tagline: {
    ...typography.bodyLg,
    color: colors.white,
    textAlign: "center",
    ...gradientTextShadow,
  },
  logoCenterWrap: {
    position: "absolute",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  logoGlow: {
    position: "absolute",
  },
  logoBox: {
    width: 160,
    height: 160,
    borderRadius: radii.logo,
    backgroundColor: colors.whiteSoft,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    ...shadows.logo,
  },
  logoImage: {
    width: 112,
    height: 112,
  },
  footer: {
    alignItems: "center",
    zIndex: 2,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.livePillBg,
    borderWidth: 1,
    borderColor: colors.livePillBorder,
    ...shadows.soft,
  },
  dotWrap: {
    width: 12,
    height: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dotPulse: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  dotCore: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
  },
  liveText: {
    ...typography.caption,
    color: colors.white,
    letterSpacing: 0.3,
  },
});