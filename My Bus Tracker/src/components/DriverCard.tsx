import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius, shadows, spacing } from "@/theme";

type DriverCardProps = {
  children: React.ReactNode;
  highlighted?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function DriverCard({
  children,
  highlighted = false,
  style,
}: DriverCardProps) {
  return (
    <View
      style={[
        styles.card,
        highlighted ? styles.highlighted : styles.standard,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    ...shadows.soft,
  },
  standard: {
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  highlighted: {
    borderWidth: 2,
    borderColor: colors.sunriseStart,
    ...shadows.sunrise,
  },
});
