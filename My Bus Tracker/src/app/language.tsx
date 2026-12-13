import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DriverCard } from "@/components/DriverCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage, type Language } from "@/i18n";
import { colors, fonts, radius, shadows, spacing } from "@/theme";

export default function LanguageScreen() {
  const router = useRouter();
  const { setLanguage } = useLanguage();

  const handleSelect = async (lang: Language) => {
    await setLanguage(lang);
    router.replace("/login");
  };

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.logoCard}>
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        <DriverCard style={styles.card}>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.englishTitle}
          >
            Choose Your Language
          </Text>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.tamilTitle}
          >
            உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்
          </Text>

          <View style={styles.buttonGroup}>
            <PrimaryButton label="English" onPress={() => handleSelect("en")} />
            <PrimaryButton label="தமிழ்" onPress={() => handleSelect("ta")} />
          </View>
        </DriverCard>
      </SafeAreaView>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.pageMargin,
  },
  logoCard: {
    width: 124,
    height: 124,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    padding: 10,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    ...shadows.sunrise,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.md,
  },
  card: {
    maxWidth: 420,
    padding: spacing.xl,
    alignItems: "center",
  },
  englishTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  tamilTitle: {
    fontFamily: fonts.bodyTa,
    fontSize: 20,
    lineHeight: 30,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.xl,
  },
  buttonGroup: {
    width: "100%",
    gap: spacing.md,
  },
});
