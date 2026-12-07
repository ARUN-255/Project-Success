import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useLanguage } from "@/i18n";
import { colors, fonts, radii, shadows, spacing } from "@/theme";

type TabName = "home" | "schedule" | "profile";

type BottomTabBarProps = {
  active: TabName;
};

export function BottomTabBar({ active }: BottomTabBarProps) {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const go = (tab: TabName, path: "/home" | "/schedule" | "/profile") => {
    if (tab === active) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace(path);
  };

  return (
    <SafeAreaView edges={["bottom"]} style={styles.safeWrap}>
      <View style={styles.bar} accessibilityRole="tablist">
        <Pressable
          onPress={() => go("home", "/home")}
          accessibilityRole="tab"
          accessibilityLabel={t("tabHome")}
          accessibilityState={{ selected: active === "home" }}
          style={styles.tabItem}
        >
          <View style={[styles.pill, active === "home" && styles.pillActive]}>
            <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
              <Path
                d="M3 9.5L10 3.5L17 9.5V16.5C17 17.05 16.55 17.5 16 17.5H4C3.45 17.5 3 17.05 3 16.5V9.5Z"
                fill={active === "home" ? colors.deepOrange : "none"}
                stroke={
                  active === "home" ? colors.deepOrange : colors.textSecondary
                }
                strokeWidth={1.8}
              />
            </Svg>
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { fontFamily: bodyFont },
              active === "home" && styles.labelActive,
            ]}
          >
            {t("tabHome")}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => go("schedule", "/schedule")}
          accessibilityRole="tab"
          accessibilityLabel={t("tabSchedule")}
          accessibilityState={{ selected: active === "schedule" }}
          style={styles.tabItem}
        >
          <View
            style={[styles.pill, active === "schedule" && styles.pillActive]}
          >
            <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
              <Rect
                x={3}
                y={4}
                width={14}
                height={13}
                rx={3}
                stroke={
                  active === "schedule"
                    ? colors.deepOrange
                    : colors.textSecondary
                }
                strokeWidth={1.8}
              />
              <Path
                d="M3 8.5H17M7 2.5V5.5M13 2.5V5.5"
                stroke={
                  active === "schedule"
                    ? colors.deepOrange
                    : colors.textSecondary
                }
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </Svg>
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { fontFamily: bodyFont },
              active === "schedule" && styles.labelActive,
            ]}
          >
            {t("tabSchedule")}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => go("profile", "/profile")}
          accessibilityRole="tab"
          accessibilityLabel={t("tabProfile")}
          accessibilityState={{ selected: active === "profile" }}
          style={styles.tabItem}
        >
          <View
            style={[styles.pill, active === "profile" && styles.pillActive]}
          >
            <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
              <Circle
                cx={10}
                cy={7}
                r={3.2}
                stroke={
                  active === "profile"
                    ? colors.deepOrange
                    : colors.textSecondary
                }
                strokeWidth={1.8}
              />
              <Path
                d="M4.5 16.5C4.5 13.7 6.9 12 10 12C13.1 12 15.5 13.7 15.5 16.5"
                stroke={
                  active === "profile"
                    ? colors.deepOrange
                    : colors.textSecondary
                }
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </Svg>
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { fontFamily: bodyFont },
              active === "profile" && styles.labelActive,
            ]}
          >
            {t("tabProfile")}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeWrap: {
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    ...shadows.sheet,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  pill: {
    width: 56,
    height: 32,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pillActive: {
    backgroundColor: "#FFF3E8",
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  labelActive: {
    color: colors.deepOrange,
    fontWeight: "700",
  },
});