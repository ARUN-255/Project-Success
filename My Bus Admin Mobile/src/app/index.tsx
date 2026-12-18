import { StyleSheet, Text, View } from "react-native";
import { t } from "@/i18n";
import { colors, spacing } from "@/theme";

export default function HomePlaceholderScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t("appTitle")}</Text>
      <Text style={styles.subtitle}>{t("comingSoon")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.deepNavy,
    padding: spacing.lg,
  },
  title: {
    color: colors.white,
    fontSize: 28,
    fontWeight: "700",
    marginBottom: spacing.sm,
    textAlign: "center",
  },
  subtitle: {
    color: colors.goldenYellow,
    fontSize: 16,
    textAlign: "center",
  },
});
