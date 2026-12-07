import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage, type Language } from "@/i18n";
import { en } from "@/i18n/en";
import { ta } from "@/i18n/ta";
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

type LanguageOptionCardProps = {
  badge: string;
  badgeSize?: number;
  title: string;
  subtitle: string;
  isTamilSub?: boolean;
  selected: boolean;
  onPress: () => void;
};

function LanguageOptionCard({
  badge,
  badgeSize = 24,
  title,
  subtitle,
  isTamilSub = false,
  selected,
  onPress,
}: LanguageOptionCardProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const cardInner = (
    <View style={[styles.cardInner, selected && styles.cardInnerSelected]}>
      <View style={styles.cardLeft}>
        <View style={styles.badgeShadow}>
          <LinearGradient
            colors={gradients.sunrise.colors}
            locations={gradients.sunrise.locations}
            start={gradients.sunrise.start}
            end={gradients.sunrise.end}
            style={styles.badge}
          >
            <View style={styles.badgeTopHighlight} />
            <Text style={[styles.badgeText, { fontSize: badgeSize }]}>
              {badge}
            </Text>
          </LinearGradient>
        </View>

        <View style={styles.cardTextWrap}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.cardSub,
              { fontFamily: isTamilSub ? fonts.bodyTa : fonts.bodyEn },
            ]}
          >
            {subtitle}
          </Text>
        </View>
      </View>

      {selected ? (
        <View style={styles.checkCircleSelected}>
          <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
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
        <View style={styles.checkCircleUnselected} />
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
        onPressIn={() => animateTo(0.97)}
        onPressOut={() => animateTo(1)}
        accessibilityRole="radio"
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
              {cardInner}
            </LinearGradient>
          </View>
        ) : (
          <View style={styles.cardUnselected}>{cardInner}</View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function LanguageScreen() {
  const router = useRouter();
  const { setLanguage, t } = useLanguage();
  const [selected, setSelected] = useState<Language>("en");
  const btnScale = useRef(new Animated.Value(1)).current;

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const activeDict = selected === "ta" ? ta : en;

  const handleContinue = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await setLanguage(selected);
    router.replace("/college");
  };

  return (
    <View style={styles.screen}>
      <SunriseBackground style={styles.hero}>
        <SafeAreaView edges={["top"]} style={styles.heroInner}>
          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>{t("langTitleEn")}</Text>
            <Text style={styles.heroSub}>{t("langTitleTa")}</Text>
          </View>

          <View style={styles.heroLogoBox}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.heroLogoImage}
              resizeMode="contain"
            />
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        <View style={styles.cardsGroup}>
          <LanguageOptionCard
            badge="EN"
            badgeSize={24}
            title={t("langEnglishTitle")}
            subtitle={t("langEnglishSub")}
            selected={selected === "en"}
            onPress={() => setSelected("en")}
          />

          <LanguageOptionCard
            badge="த"
            badgeSize={30}
            title={t("langTamilTitle")}
            subtitle={t("langTamilSub")}
            isTamilSub
            selected={selected === "ta"}
            onPress={() => setSelected("ta")}
          />
        </View>

        <View style={styles.footer}>
          <Animated.View
            style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
          >
            <Pressable
              onPress={handleContinue}
              onPressIn={() => animateBtn(0.97)}
              onPressOut={() => animateBtn(1)}
              style={styles.continueShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.continueBtn}
              >
                <Text
                  style={[
                    styles.continueText,
                    {
                      fontFamily:
                        selected === "ta" ? fonts.bodyTa : fonts.bodyEn,
                    },
                  ]}
                >
                  {activeDict.continueBtn}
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

          <Text
            style={[
              styles.footerNote,
              {
                fontFamily: selected === "ta" ? fonts.bodyTa : fonts.bodyEn,
              },
            ]}
          >
            {activeDict.langChangeLater}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  hero: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl + spacing.md,
  },
  heroInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  heroTextWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  heroTitle: {
    ...typography.headline,
    color: colors.white,
    ...gradientTextShadow,
  },
  heroSub: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 18,
    lineHeight: 25,
    color: colors.white,
    ...gradientTextShadow,
  },
  heroLogoBox: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: colors.whiteSoft,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.sm,
    ...shadows.logo,
  },
  heroLogoImage: {
    width: 68,
    height: 68,
  },
  sheet: {
    flex: 1,
    marginTop: -spacing.xl,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    justifyContent: "space-between",
    ...shadows.sheet,
  },
  cardsGroup: {
    gap: spacing.md,
  },
  cardSelectedShadow: {
    borderRadius: radii.card,
    backgroundColor: colors.white,
    ...shadows.orangeGlow,
  },
  cardGradientBorder: {
    borderRadius: radii.card,
    padding: 2,
  },
  cardUnselected: {
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  cardInner: {
    minHeight: 94,
    borderRadius: radii.card - 1,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  cardInnerSelected: {
    minHeight: 92,
    borderRadius: radii.card - 2,
  },
  cardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  badgeShadow: {
    borderRadius: radii.badge,
    ...shadows.orangeGlow,
  },
  badge: {
    width: 60,
    height: 60,
    borderRadius: radii.badge,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  badgeTopHighlight: {
    position: "absolute",
    top: 0,
    left: 6,
    right: 6,
    height: 2,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.45)",
  },
  badgeText: {
    fontFamily: fonts.headingExtraBold,
    color: colors.white,
  },
  cardTextWrap: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    ...typography.cardTitle,
    color: colors.deepNavy,
  },
  cardSub: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  checkCircleSelected: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.electricBlue,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.blueGlow,
  },
  checkCircleUnselected: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderRadio,
    backgroundColor: colors.white,
  },
  footer: {
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  btnWrap: {
    width: "100%",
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
  footerNote: {
    ...typography.caption,
    color: colors.deepNavy,
    textAlign: "center",
  },
});