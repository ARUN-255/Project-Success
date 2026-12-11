import { AntDesign } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, fonts, shadows, spacing } from "@/theme";
import { playTap } from "@/utils/feedback";

type GoogleButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

export function GoogleButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: GoogleButtonProps) {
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
        styles.button,
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.textPrimary} />
      ) : (
        <View style={styles.content}>
          <AntDesign name="google" size={24} color="#DB4437" />
          <Text style={[styles.label, { fontFamily: bodyFont }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: "100%",
    minHeight: buttonMetrics.googleHeight,
    backgroundColor: colors.surface,
    borderRadius: buttonMetrics.radius,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    ...shadows.soft,
  },
  buttonPressed: {
    backgroundColor: colors.surfacePressed,
    transform: [{ scale: 0.97 }],
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  label: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.textPrimary,
  },
});
