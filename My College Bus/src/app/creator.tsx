import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { BottomTabBar } from "@/components/BottomTabBar";
import { useLanguage } from "@/i18n";
import { colors, fonts, radii, shadows, spacing } from "@/theme";

// Customize your personal details & links here anytime
const DEVELOPER_NAME = "Arun";
const DEVELOPER_ROLE = "Creator · Bronzera Labs";
const GITHUB_URL = "https://github.com/ARUN-255";
const STACK = ["React Native", "Spring Boot", "MapLibre", "PostgreSQL"];

export default function CreatorScreen() {
  const router = useRouter();
  const { lang } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const openLink = async (url: string) => {
    Haptics.selectionAsync().catch(() => {});
    try {
      await Linking.openURL(url);
    } catch {
      // Ignore if device has no browser handler
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.heroCard, shadows.soft]}>
          <View style={styles.avatarRing}>
            <Text style={styles.avatarText}>AR</Text>
          </View>
          <View style={styles.heroBadge}>
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8 5.8 21.3l2.4-7.4L2 9.4h7.6L12 2z"
                fill={colors.deepOrange}
              />
            </Svg>
            <Text style={[styles.heroBadgeText, { fontFamily: bodyFont }]}>
              {lang === "ta" ? "உருவாக்குநர்" : "Behind the App"}
            </Text>
          </View>
          <Text style={styles.heroName}>{DEVELOPER_NAME}</Text>
          <Text style={[styles.heroRole, { fontFamily: bodyFont }]}>
            {DEVELOPER_ROLE}
          </Text>
        </View>

        <View style={[styles.card, shadows.soft]}>
          <Text style={styles.sectionTitle}>
            {lang === "ta" ? "இதை ஏன் உருவாக்கினேன்" : "Why I built this"}
          </Text>
          <Text style={[styles.bodyText, { fontFamily: bodyFont }]}>
            {lang === "ta"
              ? "கல்லூரி பேருந்து எங்கே இருக்கிறது என்று தெரியாமல் சாலையில் காத்திருப்பதை மாற்றவே My College Bus உருவாக்கப்பட்டது. நேரலை இருப்பிடம், துல்லியமான நேரம் மற்றும் எளிமையான அனுபவம் — மாணவர்களுக்காக."
              : "My College Bus started with one simple goal: no student should have to stand by the road wondering where their bus is. Live route tracking, honest ETAs, and a clean experience built for everyday campus rides."}
          </Text>
        </View>

        <View style={[styles.card, shadows.soft]}>
          <Text style={styles.sectionTitle}>
            {lang === "ta" ? "பயன்படுத்திய தொழில்நுட்பங்கள்" : "Built with"}
          </Text>
          <View style={styles.chipWrap}>
            {STACK.map((item) => (
              <View key={item} style={styles.chip}>
                <Text style={[styles.chipText, { fontFamily: bodyFont }]}>
                  {item}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.card, shadows.soft]}>
          <Text style={styles.sectionTitle}>
            {lang === "ta" ? "தொடர்புகொள்ள" : "Connect"}
          </Text>
          <Pressable
            onPress={() => openLink(GITHUB_URL)}
            style={styles.linkBtn}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.72 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0112 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.27 10.27 0 0022 12.26C22 6.58 17.52 2 12 2z"
                fill={colors.white}
              />
            </Svg>
            <Text style={[styles.linkBtnText, { fontFamily: bodyFont }]}>
              GitHub · ARUN-255
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/bug-report" as any);
            }}
            style={styles.bugBtn}
          >
            <Text style={[styles.bugBtnText, { fontFamily: bodyFont }]}>
              {lang === "ta" ? "பிழை / கருத்து தெரிவிக்க" : "Report a bug or feedback"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerHero}>{"Never miss\nyour bus"}</Text>
          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { fontFamily: bodyFont }]}>
              Made with
            </Text>
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                fill="#EF4444"
              />
            </Svg>
            <Text style={[styles.footerText, { fontFamily: bodyFont }]}>
              for students
            </Text>
          </View>
        </View>
      </ScrollView>

      <BottomTabBar active="creator" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.softGrey,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: 14,
    paddingBottom: 28,
  },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: 22,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 8,
  },
  avatarRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.deepOrange,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
    ...shadows.orangeGlow,
  },
  avatarText: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.white,
    letterSpacing: 1,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.deepOrange,
  },
  heroName: {
    fontSize: 24,
    fontWeight: "900",
    color: colors.deepNavy,
    marginTop: 2,
  },
  heroRole: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.deepNavy,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.deepNavy,
  },
  linkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: radii.pill,
    backgroundColor: colors.deepNavy,
  },
  linkBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.white,
  },
  bugBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  bugBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.deepOrange,
  },
  footer: {
    alignItems: "flex-start",
    paddingHorizontal: 8,
    paddingTop: 18,
    paddingBottom: 8,
    gap: 8,
  },
  footerHero: {
    fontSize: 36,
    fontWeight: "900",
    lineHeight: 38,
    letterSpacing: -0.8,
    color: "rgba(100, 116, 139, 0.38)",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  footerText: {
    fontSize: 14,
    fontWeight: "600",
    color: "rgba(100, 116, 139, 0.78)",
  },
});
