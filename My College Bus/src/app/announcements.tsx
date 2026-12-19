import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { type AnnouncementItem, getMyAnnouncements } from "@/api/me";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { colors, fonts, radii, shadows, spacing, typography } from "@/theme";
import { setLastSeenAnnouncementId } from "@/utils/settings";

export default function AnnouncementsScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await getMyAnnouncements(lang);
      setItems(list);
      if (list.length > 0) {
        const maxId = Math.max(...list.map((a) => a.id));
        await setLastSeenAnnouncementId(maxId);
      }
    } catch {
      setError(t("announcementsError"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [lang, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return (
    <View style={styles.screen}>
      <View style={styles.headerWrap}>
        <SunriseBackground>{null}</SunriseBackground>
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel={t("goBackA11y")}
            style={styles.backBtn}
          >
            <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
              <Path
                d="M12.5 5L7.5 10L12.5 15"
                stroke={colors.deepNavy}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
          <Text style={styles.headerTitle}>{t("announcementsTitle")}</Text>
          <Text style={[styles.headerSub, { fontFamily: bodyFont }]}>
            {t("announcementsSubtitle")}
          </Text>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              tintColor={colors.deepOrange}
            />
          }
        >
          {loading ? (
            <ActivityIndicator color={colors.deepOrange} style={{ marginTop: spacing.lg }} />
          ) : error ? (
            <Text style={[styles.emptyText, { fontFamily: bodyFont }]}>{error}</Text>
          ) : items.length === 0 ? (
            <Text style={[styles.emptyText, { fontFamily: bodyFont }]}>
              {t("announcementsEmpty")}
            </Text>
          ) : (
            items.map((item) => {
              const isWarning = item.severity === "WARNING";
              return (
                <View
                  key={item.id}
                  style={[styles.card, isWarning ? styles.warningCard : null]}
                >
                  <View style={styles.badgeRow}>
                    <View
                      style={[
                        styles.badge,
                        isWarning ? styles.warningBadge : styles.infoBadge,
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          isWarning ? styles.warningBadgeText : styles.infoBadgeText,
                        ]}
                      >
                        {item.routeName || t("announcementsCollegeWide")}
                      </Text>
                    </View>
                    <Text style={[styles.dateText, { fontFamily: bodyFont }]}>
                      {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                  </View>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={[styles.cardBody, { fontFamily: bodyFont }]}>
                    {item.body}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.deepOrange },
  headerWrap: { overflow: "hidden", paddingBottom: spacing.lg },
  headerContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    gap: 6,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
    ...shadows.soft,
  },
  headerTitle: {
    ...typography.headline,
    color: colors.white,
  },
  headerSub: {
    fontSize: 16,
    color: "rgba(255,255,255,0.92)",
  },
  sheet: {
    flex: 1,
    backgroundColor: "#F6F5FB",
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: "hidden",
  },
  sheetContent: {
    padding: spacing.pageMargin,
    gap: 12,
    paddingBottom: spacing.xl * 2,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.collegeCard,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 6,
    ...shadows.soft,
  },
  warningCard: {
    borderColor: "#F59E0B",
    backgroundColor: "#FFFBEB",
  },
  badgeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  infoBadge: { backgroundColor: "#EEF2FF" },
  warningBadge: { backgroundColor: "#FEF3C7" },
  badgeText: { fontSize: 12, fontWeight: "700" },
  infoBadgeText: { color: colors.electricBlue },
  warningBadgeText: { color: "#92400E" },
  dateText: { fontSize: 12, color: colors.textSecondary },
  cardTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 17,
    color: colors.deepNavy,
  },
  cardBody: {
    fontSize: 15,
    color: colors.textSecondary,
    lineHeight: 22,
  },
});
