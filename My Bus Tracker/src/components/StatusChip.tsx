import { StyleSheet, Text, View } from "react-native";
import { useLanguage } from "@/i18n";
import { colors, fonts, radius } from "@/theme";

export type StatusChipVariant =
  | "ready"
  | "running"
  | "done"
  | "warning"
  | "error";

type StatusChipProps = {
  label: string;
  variant: StatusChipVariant;
  showDot?: boolean;
};

const VARIANT_STYLES: Record<
  StatusChipVariant,
  { bg: string; text: string; dot: string }
> = {
  ready: {
    bg: colors.successContainer,
    text: colors.onSuccessContainer,
    dot: colors.success,
  },
  running: {
    bg: colors.liveBlue,
    text: colors.onLiveBlue,
    dot: colors.onLiveBlue,
  },
  done: {
    bg: colors.surfaceContainer,
    text: colors.textSecondary,
    dot: colors.textSecondary,
  },
  warning: {
    bg: colors.warningContainer,
    text: colors.onWarningContainer,
    dot: colors.warning,
  },
  error: {
    bg: colors.errorContainer,
    text: colors.onErrorContainer,
    dot: colors.error,
  },
};

export function StatusChip({
  label,
  variant,
  showDot = variant === "ready" || variant === "running",
}: StatusChipProps) {
  const { language } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const palette = VARIANT_STYLES[variant];

  return (
    <View style={[styles.chip, { backgroundColor: palette.bg }]}>
      {showDot ? (
        <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      ) : null}
      <Text style={[styles.text, { color: palette.text, fontFamily: bodyFont }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
  },
});
