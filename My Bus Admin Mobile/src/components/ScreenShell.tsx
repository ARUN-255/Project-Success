import type { ReactNode } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radii, spacing } from "@/theme";

type ScreenShellProps = {
  title: string;
  subtitle?: string;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  error?: string | null;
  rightAction?: ReactNode;
  children: ReactNode;
};

export function ScreenShell({
  title,
  subtitle,
  loading = false,
  refreshing = false,
  onRefresh,
  error,
  rightAction,
  children,
}: ScreenShellProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {rightAction}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.brightOrange}
            />
          ) : undefined
        }
      >
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading && !refreshing ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.deepOrange} />
          </View>
        ) : (
          children
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View style={styles.segmentWrap}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <TouchableOpacity
            key={opt.key}
            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
            onPress={() => onChange(opt.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "ok" | "warn" | "bad" | "neutral";
}) {
  const palette =
    tone === "ok"
      ? { bg: "#ECFDF5", fg: "#065F46" }
      : tone === "warn"
      ? { bg: "#FFFBEB", fg: "#92400E" }
      : tone === "bad"
      ? { bg: colors.errorBg, fg: colors.error }
      : { bg: colors.softGrey, fg: colors.textSecondary };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.deepNavy },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.deepNavy,
  },
  headerText: { flex: 1, marginRight: spacing.sm },
  title: { color: colors.white, fontSize: 24, fontWeight: "800" },
  subtitle: { color: colors.goldenYellow, fontSize: 13, marginTop: 2 },
  scroll: { flex: 1, backgroundColor: colors.softGrey, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  content: { padding: spacing.md, paddingBottom: spacing.xxl },
  center: { paddingVertical: 48, alignItems: "center" },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: { color: colors.error, fontSize: 13, fontWeight: "600" },
  segmentWrap: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    padding: 4,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  segmentBtnActive: { backgroundColor: colors.deepNavy },
  segmentText: { color: colors.textSecondary, fontSize: 13, fontWeight: "700" },
  segmentTextActive: { color: colors.white },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    alignSelf: "flex-start",
  },
  pillText: { fontSize: 11, fontWeight: "700" },
});
