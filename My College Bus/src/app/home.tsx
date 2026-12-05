import { StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "@/i18n";
import { colors, fonts, typography } from "@/theme";

export default function HomeScreen() {
  const { lang, t } = useLanguage();

  return (
    <SafeAreaView style={styles.screen}>
      <Text
        style={[
          styles.title,
          { fontFamily: lang === "ta" ? fonts.headingBold : fonts.headingBold },
        ]}
      >
        {t("homeTitle")}
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...typography.headline,
    color: colors.deepNavy,
  },
});