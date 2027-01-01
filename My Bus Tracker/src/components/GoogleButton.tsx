import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useLanguage } from "@/i18n";
import { fonts } from "@/theme";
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
        <ActivityIndicator size="small" color="#1F1F1F" />
      ) : (
        <View style={styles.content}>
          <Image
            source={require("../../assets/images/g-logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={[styles.label, { fontFamily: bodyFont }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: "100%",
    minHeight: 48,
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#747775",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  buttonPressed: {
    backgroundColor: "#F2F2F2",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 20,
    height: 20,
  },
  label: {
    fontSize: 15,
    fontWeight: "500",
    color: "#1F1F1F",
  },
});
