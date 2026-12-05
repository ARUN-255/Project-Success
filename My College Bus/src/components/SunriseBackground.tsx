import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { colors, gradients } from "@/theme";

type SunriseBackgroundProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function SunriseBackground({ children, style }: SunriseBackgroundProps) {
  return (
    <View style={[styles.container, style]}>
      <LinearGradient
        colors={gradients.sunrise.colors}
        locations={gradients.sunrise.locations}
        start={gradients.sunrise.start}
        end={gradients.sunrise.end}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width={340}
        height={340}
        viewBox="0 0 340 340"
        style={styles.bottomLeftGlow}
        pointerEvents="none"
      >
        <Defs>
          <RadialGradient id="blueGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.electricBlue} stopOpacity="0.28" />
            <Stop offset="55%" stopColor={colors.electricBlue} stopOpacity="0.12" />
            <Stop offset="100%" stopColor={colors.electricBlue} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="170" cy="170" r="170" fill="url(#blueGlow)" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
  },
  bottomLeftGlow: {
    position: "absolute",
    bottom: -120,
    left: -120,
  },
});