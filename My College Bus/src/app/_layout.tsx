import {
  BalooThambi2_600SemiBold,
  BalooThambi2_700Bold,
  BalooThambi2_800ExtraBold,
} from "@expo-google-fonts/baloo-thambi-2";
import { HindMadurai_600SemiBold } from "@expo-google-fonts/hind-madurai";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PushBanner } from "@/components/PushBanner";
import { ReopenAdSheet } from "@/components/ReopenAdSheet";
import { LanguageProvider } from "@/i18n";
import { usePushNotifications } from "@/push/usePushNotifications";
import { ADS_PLACEHOLDER_ENABLED } from "@/utils/settings";
import { SignupSessionProvider } from "@/utils/signupSession";

SplashScreen.preventAutoHideAsync();

const REOPEN_AD_THRESHOLD_MS = 30 * 60 * 1000;

function PushNotificationBridge() {
  const { banner, dismissBanner, handleBannerPress } = usePushNotifications();
  return (
    <PushBanner
      banner={banner}
      onPress={handleBannerPress}
      onDismiss={dismissBanner}
    />
  );
}

export default function RootLayout() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const [showReopenAd, setShowReopenAd] = useState(false);
  const backgroundedAtRef = useRef<number | null>(null);
  const appStateRef = useRef<string>(AppState.currentState ?? "active");

  const [fontsLoaded, fontError] = useFonts({
    BalooThambi2_600SemiBold,
    BalooThambi2_700Bold,
    BalooThambi2_800ExtraBold,
    PlusJakartaSans_600SemiBold,
    HindMadurai_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (!ADS_PLACEHOLDER_ENABLED) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === "background" || nextState === "inactive") {
        if (backgroundedAtRef.current === null) {
          backgroundedAtRef.current = Date.now();
        }
      } else if (nextState === "active" && prev !== "active") {
        const bgAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (
          bgAt !== null &&
          Date.now() - bgAt >= REOPEN_AD_THRESHOLD_MS &&
          pathnameRef.current !== "/track"
        ) {
          setShowReopenAd(true);
        }
      }
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <LanguageProvider>
        <SignupSessionProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
          <PushNotificationBridge />
          <ReopenAdSheet
            visible={showReopenAd}
            onClose={() => setShowReopenAd(false)}
          />
        </SignupSessionProvider>
      </LanguageProvider>
    </GestureHandlerRootView>
  );
}
