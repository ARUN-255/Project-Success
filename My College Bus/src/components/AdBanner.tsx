import { StyleSheet, Text, View } from "react-native";
import { useLanguage } from "@/i18n";
import { colors, fonts, radii } from "@/theme";
import { ADS_PLACEHOLDER_ENABLED } from "@/utils/settings";

type AdBannerProps = {
  compact?: boolean;
};

export function AdBanner({ compact = false }: AdBannerProps) {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  if (!ADS_PLACEHOLDER_ENABLED) {
    return null;
  }

  return (
    <View style={[styles.banner, compact && styles.bannerCompact]}>
      <View style={styles.adTag}>
        <Text style={styles.adTagText}>{t("adTag")}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.adText, { fontFamily: bodyFont }]}>
        {t("adBannerPlaceholder")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.badge,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  bannerCompact: {
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  adTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: "#F3F1FB",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  adTagText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  adText: {
    flex: 1,
    fontSize: 15,
    color: colors.textSecondary,
  },
});
