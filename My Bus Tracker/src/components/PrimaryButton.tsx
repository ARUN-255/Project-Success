import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { buttonMetrics, colors, typography } from "@/theme";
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
  const isDisabled = loading || disabled;

  return (
    <Pressable
      onPress={() => {
        playTap();
        onPress();
      }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.textPrimary} />
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: "100%",
    minHeight: buttonMetrics.height,
    backgroundColor: colors.brand,
    borderRadius: buttonMetrics.radius,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    elevation: 2,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  buttonPressed: {
    backgroundColor: colors.brandPressed,
    transform: [{ scale: 0.97 }],
    elevation: 0,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  label: {
    ...typography.button,
    color: colors.textPrimary,
  },
});