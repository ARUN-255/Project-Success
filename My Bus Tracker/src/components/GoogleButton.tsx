import { AntDesign } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { buttonMetrics, colors, spacing } from "@/theme";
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
        <View style={styles.content}>
          <AntDesign name="google" size={22} color="#DB4437" />
          <Text style={styles.label}>{label}</Text>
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
    borderColor: colors.inputBorder,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    elevation: 1,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  buttonPressed: {
    backgroundColor: colors.surfacePressed,
    transform: [{ scale: 0.97 }],
    elevation: 0,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  label: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.textPrimary,
  },
});