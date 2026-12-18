import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "@/i18n";
import { colors, spacing } from "@/theme";

export default function NotFoundScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t("notFoundTitle")}</Text>
      <Link href="/" style={styles.link}>
        {t("goHome")}
      </Link>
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
    fontSize: 20,
    fontWeight: "600",
    marginBottom: spacing.md,
  },
  link: {
    color: colors.goldenYellow,
    fontSize: 16,
    textDecorationLine: "underline",
  },
});
