import {
  BalooThambi2_600SemiBold,
  BalooThambi2_700Bold,
  BalooThambi2_800ExtraBold,
} from "@expo-google-fonts/baloo-thambi-2";
import { HindMadurai_600SemiBold } from "@expo-google-fonts/hind-madurai";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { LanguageProvider } from "@/i18n";
import { SignupSessionProvider } from "@/utils/signupSession";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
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

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <LanguageProvider>
      <SignupSessionProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, animation: "fade" }} />
      </SignupSessionProvider>
      </LanguageProvider>
    </GestureHandlerRootView>
  );
}