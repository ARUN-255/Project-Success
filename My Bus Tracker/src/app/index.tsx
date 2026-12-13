import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { getToken } from "@/api/client";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

export default function SplashScreen() {
  const router = useRouter();
  const { language, isLoaded, t } = useLanguage();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [pulse] = useState(() => new Animated.Value(1));
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;

  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.3,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ])
    );
    blink.start();

    const timer = setTimeout(() => {
      setMinDelayDone(true);
    }, 2000);

    return () => {
      blink.stop();
      clearTimeout(timer);
    };
  }, [pulse]);

  useEffect(() => {
    if (!isLoaded || !minDelayDone) return;
    let cancelled = false;

    const navigateNext = async () => {
      if (!language) {
        router.replace("/language");
        return;
      }

      const token = await getToken();
      if (cancelled) return;

      if (!token) {
        router.replace("/login");
        return;
      }

      try {
        const fg = await Location.getForegroundPermissionsAsync();
        const bg = await Location.getBackgroundPermissionsAsync();
        if (cancelled) return;
        if (fg.status === "granted" && bg.status === "granted") {
          router.replace("/routes");
        } else {
          router.replace("/permissions");
        }
      } catch {
        if (!cancelled) router.replace("/permissions");
      }
    };

    navigateNext();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, minDelayDone, language, router]);

  return (
    <SunriseBackground style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.logoCard}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={styles.appTitle}
      >
        My Bus Tracker
      </Text>
      <Animated.Text
        style={[styles.loadingText, { opacity: pulse, fontFamily: bodyFont }]}
      >
        {t("loading")}
      </Animated.Text>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  logoCard: {
    width: 152,
    height: 152,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    padding: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    ...shadows.sunrise,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.lg,
  },
  appTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 34,
    lineHeight: 42,
    color: colors.onBrand,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  loadingText: {
    fontSize: 20,
    lineHeight: 28,
    color: "rgba(255,255,255,0.92)",
    textAlign: "center",
  },
});
