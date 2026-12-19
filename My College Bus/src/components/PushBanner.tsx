import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/i18n";
import type { ForegroundPushBanner } from "@/push/usePushNotifications";
import { colors, fonts, radii, shadows, spacing } from "@/theme";

type Props = {
  banner: ForegroundPushBanner | null;
  onPress: () => void;
  onDismiss: () => void;
};

export function PushBanner({ banner, onPress, onDismiss }: Props) {
  const insets = useSafeAreaInsets();
  const { lang } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  if (!banner) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { top: Math.max(insets.top, 12) + 8 }]}
    >
      <Pressable onPress={onPress} style={styles.card}>
        <View style={styles.accent} />
        <View style={styles.textWrap}>
          {banner.title ? (
            <Text numberOfLines={1} style={styles.title}>
              {banner.title}
            </Text>
          ) : null}
          {banner.body ? (
            <Text
              numberOfLines={2}
              style={[styles.body, { fontFamily: bodyFont }]}
            >
              {banner.body}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={onDismiss}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          style={styles.closeBtn}
        >
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: spacing.pageMargin,
    right: spacing.pageMargin,
    zIndex: 999,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: radii.collegeCard,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sheet,
  },
  accent: {
    width: 4,
    alignSelf: "stretch",
    borderRadius: 2,
    backgroundColor: colors.deepOrange,
  },
  textWrap: { flex: 1, gap: 2 },
  title: {
    fontFamily: fonts.headingBold,
    fontSize: 15,
    color: colors.deepNavy,
  },
  body: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.softGrey,
  },
  closeText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textSecondary,
    lineHeight: 20,
  },
});
