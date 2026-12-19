import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { ApiError } from "@/api/client";
import { getColleges, type College } from "@/api/colleges";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradients,
  gradientTextShadow,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";
import { useSignupSession } from "@/utils/signupSession";

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CB";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

type CollegeCardProps = {
  college: College;
  selected: boolean;
  bodyFont: string;
  onPress: () => void;
};

function CollegeCard({
  college,
  selected,
  bodyFont,
  onPress,
}: CollegeCardProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const inner = (
    <View style={[styles.cardInner, selected && styles.cardInnerSelected]}>
      <View style={styles.cardLeft}>
        <LinearGradient
          colors={gradients.sunrise.colors}
          locations={gradients.sunrise.locations}
          start={gradients.sunrise.start}
          end={gradients.sunrise.end}
          style={styles.avatar}
        >
          <Text style={styles.avatarText}>{getInitials(college.name)}</Text>
        </LinearGradient>

        <View style={styles.cardTextWrap}>
          <Text numberOfLines={1} style={styles.collegeName}>
            {college.name}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.collegeDomain, { fontFamily: bodyFont }]}
          >
            {college.emailDomain}
          </Text>
        </View>
      </View>

      {selected ? (
        <View style={styles.checkSelected}>
          <Svg width={14} height={14} viewBox="0 0 16 16" fill="none">
            <Path
              d="M3.5 8.2L6.5 11.2L12.5 5.2"
              stroke={colors.white}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      ) : (
        <View style={styles.checkUnselected} />
      )}
    </View>
  );

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onPress();
        }}
        onPressIn={() => animateTo(0.98)}
        onPressOut={() => animateTo(1)}
        accessibilityRole="radio"
        accessibilityLabel={`${college.name}, ${college.emailDomain}`}
        accessibilityState={{ checked: selected }}
      >
        {selected ? (
          <View style={styles.cardSelectedShadow}>
            <LinearGradient
              colors={gradients.sunrise.colors}
              locations={gradients.sunrise.locations}
              start={gradients.sunrise.start}
              end={gradients.sunrise.end}
              style={styles.cardGradientBorder}
            >
              {inner}
            </LinearGradient>
          </View>
        ) : (
          <View style={styles.cardUnselected}>{inner}</View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const LEGAL_BASE_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://project-success-1.pages.dev";

export default function CollegeScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const { college: savedCollege, setCollege, clearLookup } = useSignupSession();

  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(
    savedCollege?.id ?? null
  );

  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const loadColleges = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await getColleges();
      setColleges(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setErrorMsg(t("errNetwork"));
      } else {
        setErrorMsg(t("errGeneric"));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadColleges();
  }, [loadColleges]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return colleges;
    return colleges.filter((c) => c.name.toLowerCase().includes(q));
  }, [colleges, search]);

  const selectedCollege = useMemo(
    () => colleges.find((c) => c.id === selectedId) ?? null,
    [colleges, selectedId]
  );

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/language");
    }
  };

  const handleContinue = () => {
    if (!selectedCollege) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCollege(selectedCollege);
    clearLookup();
    router.push("/details");
  };

  return (
    <View style={styles.screen}>
      <SunriseBackground style={styles.hero}>
        <SafeAreaView edges={["top"]} style={styles.heroInner}>
          <View style={styles.topRow}>
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={t("goBackA11y")}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.backBtnPressed,
              ]}
            >
              <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M11.25 4.5L6.75 9L11.25 13.5"
                  stroke={colors.deepNavy}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>

            <View style={styles.progressRow} accessibilityLabel="Step 1 of 3">
              <View style={[styles.progressDot, styles.progressDotActive]} />
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
            </View>
          </View>

          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>{t("collegeTitle")}</Text>
            <Text style={[styles.heroSub, { fontFamily: bodyFont }]}>
              {t("collegeSubtitle")}
            </Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 12, marginTop: 10 }}>
            <Pressable onPress={() => Linking.openURL(`${LEGAL_BASE_URL}/privacy`)}>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textDecorationLine: "underline" }}>Privacy Policy</Text>
            </Pressable>
            <Text style={{ fontSize: 13, color: colors.textSecondary }}>•</Text>
            <Pressable onPress={() => Linking.openURL(`${LEGAL_BASE_URL}/terms`)}>
              <Text style={{ fontSize: 13, color: colors.textSecondary, textDecorationLine: "underline" }}>Terms of Service</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView edges={["bottom"]} style={styles.sheet}>
          <View style={styles.searchWrap}>
            <View style={styles.searchIcon} pointerEvents="none">
              <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                <Circle
                  cx={9}
                  cy={9}
                  r={6}
                  stroke={colors.deepNavy}
                  strokeWidth={2}
                />
                <Path
                  d="M13.5 13.5L17 17"
                  stroke={colors.deepNavy}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t("collegeSearchPlaceholder")}
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel={t("collegeSearchA11y")}
              returnKeyType="search"
              style={[styles.searchInput, { fontFamily: bodyFont }]}
            />
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {loading ? (
              <View style={styles.skeletonGroup}>
                <View style={styles.skeletonCard} />
                <View style={styles.skeletonCard} />
                <View style={styles.skeletonCard} />
              </View>
            ) : errorMsg ? (
              <View style={styles.stateBox}>
                <Text style={[styles.stateText, { fontFamily: bodyFont }]}>
                  {errorMsg}
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    loadColleges();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t("retryBtn")}
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={[styles.retryText, { fontFamily: bodyFont }]}>
                    {t("retryBtn")}
                  </Text>
                </Pressable>
              </View>
            ) : filtered.length === 0 ? (
              <View style={styles.stateBox}>
                <Text style={[styles.stateText, { fontFamily: bodyFont }]}>
                  {colleges.length === 0 ? t("collegeNoList") : t("collegeEmpty")}
                </Text>
              </View>
            ) : (
              filtered.map((item) => (
                <CollegeCard
                  key={item.id}
                  college={item}
                  selected={item.id === selectedId}
                  bodyFont={bodyFont}
                  onPress={() => setSelectedId(item.id)}
                />
              ))
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Animated.View
              style={[
                styles.btnWrap,
                { transform: [{ scale: btnScale }] },
                !selectedCollege && styles.btnDisabled,
              ]}
            >
              <Pressable
                onPress={handleContinue}
                disabled={!selectedCollege}
                onPressIn={() => selectedCollege && animateBtn(0.97)}
                onPressOut={() => animateBtn(1)}
                accessibilityRole="button"
                accessibilityLabel={t("continueBtn")}
                accessibilityState={{ disabled: !selectedCollege }}
                style={styles.continueShadow}
              >
                <LinearGradient
                  colors={gradients.button.colors}
                  start={gradients.button.start}
                  end={gradients.button.end}
                  style={styles.continueBtn}
                >
                  <Text style={[styles.continueText, { fontFamily: bodyFont }]}>
                    {t("continueBtn")}
                  </Text>
                  <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                    <Path
                      d="M3.75 9H14.25M14.25 9L9.75 4.5M14.25 9L9.75 13.5"
                      stroke={colors.white}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  flexOne: {
    flex: 1,
  },
  hero: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl + spacing.md,
  },
  heroInner: {
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  backBtnPressed: {
    transform: [{ scale: 0.94 }],
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  progressDot: {
    width: 28,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  progressDotActive: {
    backgroundColor: colors.white,
  },
  heroTextWrap: {
    gap: spacing.xs,
  },
  heroTitle: {
    ...typography.headline,
    color: colors.white,
    ...gradientTextShadow,
  },
  heroSub: {
    ...typography.bodyLg,
    color: colors.white,
    ...gradientTextShadow,
  },
  sheet: {
    flex: 1,
    marginTop: -spacing.xl,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    ...shadows.sheet,
  },
  searchWrap: {
    position: "relative",
    justifyContent: "center",
  },
  searchIcon: {
    position: "absolute",
    left: spacing.md,
    zIndex: 2,
  },
  searchInput: {
    height: 60,
    borderRadius: radii.card,
    backgroundColor: colors.softGrey,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingLeft: 48,
    paddingRight: spacing.md,
    fontSize: 15,
    color: colors.deepNavy,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  skeletonGroup: {
    gap: spacing.sm,
  },
  skeletonCard: {
    height: 72,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.softGrey,
  },
  stateBox: {
    paddingVertical: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  stateText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  retryText: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  cardSelectedShadow: {
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    ...shadows.orangeGlow,
  },
  cardGradientBorder: {
    borderRadius: radii.collegeCard,
    padding: 2,
  },
  cardUnselected: {
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  cardInner: {
    minHeight: 72,
    borderRadius: radii.collegeCard - 1,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  cardInnerSelected: {
    minHeight: 70,
    borderRadius: radii.collegeCard - 2,
  },
  cardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 18,
    color: colors.white,
  },
  cardTextWrap: {
    flex: 1,
    gap: 2,
  },
  collegeName: {
    ...typography.collegeTitle,
    color: colors.deepNavy,
  },
  collegeDomain: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  checkSelected: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: colors.electricBlue,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.blueGlow,
  },
  checkUnselected: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderRadio,
    backgroundColor: colors.white,
  },
  footer: {
    paddingTop: spacing.xs,
  },
  btnWrap: {
    width: "100%",
  },
  btnDisabled: {
    opacity: 0.45,
  },
  continueShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  continueBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  continueText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
});