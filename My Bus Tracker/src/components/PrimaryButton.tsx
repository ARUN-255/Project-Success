import { LinearGradient } from "expo-linear-gradient";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { useLanguage } from "@/i18n";
import {
  buttonMetrics,
  colors,
  fonts,
  gradients,
  shadows,
  typography,
} from "@/theme";
import { playTap } from "@/utils/feedback";

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: PrimaryButtonProps) {
  const { language } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const isDisabled = loading || disabled;

  return (
    <Pressable
      onPress={() => {
        playTap();
        onPress();
      }}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.wrapper,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
      ]}
    >
      <LinearGradient
        colors={gradients.button.colors}
        start={gradients.button.start}
        end={gradients.button.end}
        style={styles.gradient}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.onBrand} />
        ) : (
          <Text style={[styles.label, { fontFamily: bodyFont }]}>{label}</Text>
        )}
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    borderRadius: buttonMetrics.radius,
    ...shadows.sunrise,
  },
  gradient: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.92,
  },
  disabled: {
    opacity: 0.6,
  },
  label: {
    ...typography.button,
    color: colors.onBrand,
    textAlign: "center",
  },
});
