import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { getToken } from "@/api/client";
import { useLanguage } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";

export default function SplashScreen() {
  const router = useRouter();
  const { language, isLoaded, t } = useLanguage();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.25,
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
    <View style={styles.screen}>
      <Image
        source={require("../../assets/images/logo.png")}
        style={styles.logo}
        resizeMode="contain"
      />
      <Animated.Text style={[styles.loadingText, { opacity: pulse }]}>
        {t("loading")}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  logo: {
    width: 150,
    height: 150,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },
  loadingText: {
    ...typography.subtitle,
    color: colors.textPrimary,
    textAlign: "center",
  },
});