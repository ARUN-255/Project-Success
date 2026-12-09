import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useLanguage } from "@/i18n";
import { colors, fonts, gradients, radii, shadows, spacing } from "@/theme";
import { ADS_PLACEHOLDER_ENABLED } from "@/utils/settings";

type ReopenAdSheetProps = {
  visible: boolean;
  onClose: () => void;
};

export function ReopenAdSheet({ visible, onClose }: ReopenAdSheetProps) {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const insets = useSafeAreaInsets();
  const [canClose, setCanClose] = useState(false);

  useEffect(() => {
    if (!visible) {
      setCanClose(false);
      return;
    }
    setCanClose(false);
    const timer = setTimeout(() => setCanClose(true), 2000);
    return () => clearTimeout(timer);
  }, [visible]);

  if (!ADS_PLACEHOLDER_ENABLED || !visible) {
    return null;
  }

  const handleClose = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(spacing.lg, insets.bottom + 8) },
          ]}
        >
          <View style={styles.topRow}>
            <View style={styles.heartRow}>
              <View style={styles.heartBadge}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M12 21s-7-4.5-9.5-8.5C.5 9.2 2.4 5 6.4 5c2.2 0 4.1 1.1 5.6 2.8C13.5 6.1 15.4 5 17.6 5 21.6 5 23.5 9.2 21.5 12.5 19 16.5 12 21 12 21z"
                    fill={colors.deepOrange}
                  />
                </Svg>
              </View>
              <Text style={[styles.supportText, { fontFamily: bodyFont }]}>
                {t("adReopenSupportLine")}
              </Text>
            </View>

            {canClose ? (
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel={t("closeBtn")}
                style={styles.closeBtn}
              >
                <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
                  <Path
                    d="M5 5L15 15M15 5L5 15"
                    stroke={colors.deepNavy}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
            ) : (
              <View style={styles.closePlaceholder} />
            )}
          </View>

          <View style={styles.adBox}>
            <View style={styles.adPill}>
              <Text style={styles.adPillText}>{t("adTag")}</Text>
            </View>
            <Text style={styles.adBoxTitle}>{t("adSponsoredTitle")}</Text>
            <Text style={[styles.adBoxSub, { fontFamily: bodyFont }]}>
              {t("adSponsoredSub")}
            </Text>
          </View>

          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            style={styles.ctaShadow}
          >
            <LinearGradient
              colors={gradients.button.colors}
              start={gradients.button.start}
              end={gradients.button.end}
              style={styles.ctaBtn}
            >
              <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                {t("adContinueBtn")}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(27, 20, 80, 0.48)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
    ...shadows.sheet,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heartRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  heartBadge: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
    alignItems: "center",
    justifyContent: "center",
  },
  supportText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    color: colors.deepNavy,
    fontWeight: "700",
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    alignItems: "center",
    justifyContent: "center",
  },
  closePlaceholder: {
    width: 44,
    height: 44,
  },
  adBox: {
    width: 300,
    height: 250,
    alignSelf: "center",
    borderRadius: radii.collegeCard,
    backgroundColor: colors.softGrey,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.borderRadio,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    gap: 8,
  },
  adPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  adPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  adBoxTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.deepNavy,
    textAlign: "center",
  },
  adBoxSub: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: "center",
  },
  ctaShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  ctaBtn: {
    height: 58,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.white,
  },
});
