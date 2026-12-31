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
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LanguageProvider } from "@/i18n";
import { colors, radius, spacing } from "@/theme";
import "@/api/locationTask";

SplashScreen.preventAutoHideAsync();

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("Unhandled app error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={ebStyles.container}>
          <Text style={ebStyles.title}>Something went wrong</Text>
          <Text style={ebStyles.msg}>
            Please try again or restart the app.
          </Text>
          <Pressable
            onPress={() => this.setState({ hasError: false })}
            style={ebStyles.btn}
          >
            <Text style={ebStyles.btnText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const ebStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
  },
  msg: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
  },
  btn: {
    backgroundColor: colors.sunriseStart,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    marginTop: spacing.sm,
  },
  btnText: {
    color: colors.onBrand,
    fontSize: 16,
    fontWeight: "700",
  },
});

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
    <RootErrorBoundary>
      <LanguageProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </LanguageProvider>
    </RootErrorBoundary>
  );
}
