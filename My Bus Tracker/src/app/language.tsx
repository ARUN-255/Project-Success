import { useRouter } from "expo-router";
import { Image, StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useLanguage, type Language } from "@/i18n";
import { colors, radius, spacing, typography } from "@/theme";

export default function LanguageScreen() {
  const router = useRouter();
  const { setLanguage } = useLanguage();

  const handleSelect = async (lang: Language) => {
    await setLanguage(lang);
    router.replace("/login");
  };

  return (
    <View style={styles.screen}>
      <Image
        source={require("../../assets/images/logo.png")}
        style={styles.logo}
        resizeMode="contain"
      />

      <View style={styles.card}>
        <Text style={styles.englishTitle}>Choose Your Language</Text>
        <Text style={styles.tamilTitle}>உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்</Text>

        <View style={styles.buttonGroup}>
          <PrimaryButton label="English" onPress={() => handleSelect("en")} />
          <PrimaryButton label="தமிழ்" onPress={() => handleSelect("ta")} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  logo: {
    width: 130,
    height: 130,
    borderRadius: radius.lg,
    marginBottom: spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  englishTitle: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  tamilTitle: {
    ...typography.subtitle,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 28,
    marginBottom: spacing.xl,
  },
  buttonGroup: {
    width: "100%",
    gap: spacing.md,
  },
});