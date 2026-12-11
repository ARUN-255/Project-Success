import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { gradients } from "@/theme";

type SunriseBackgroundProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function SunriseBackground({ children, style }: SunriseBackgroundProps) {
  return (
    <LinearGradient
      colors={gradients.sunrise.colors}
      locations={gradients.sunrise.locations}
      start={gradients.sunrise.start}
      end={gradients.sunrise.end}
      style={[styles.container, style]}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
