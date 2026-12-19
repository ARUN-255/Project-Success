import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { ApiError } from "@/api/client";
import { formatTime12h, getLiveLocationByRoute, type LiveLocationResponse } from "@/api/location";
import {
  type ActiveTripResponse,
  getActiveTrip,
  getBuses,
  getRoutes,
  getRouteStops,
  type TripType,
} from "@/api/routes";
import { getSchedules, type ScheduleResponse } from "@/api/schedules";
import { BottomTabBar } from "@/components/BottomTabBar";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";

type ScheduleStatus = "running" | "signal_lost" | "not_started" | "ended" | "not_running";

type RouteScheduleCard = {
  routeId: number;
  routeName: string;
  busNumber: string;
  morningStart: string | null;
  morningEnd: string | null;
  eveningStart: string | null;
  eveningEnd: string | null;
  runningToday: boolean;
  live: LiveLocationResponse | null;
  activeTrip: ActiveTripResponse | null;
};

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getNowHms(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export default function ScheduleScreen() {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const params = useLocalSearchParams<{ trip?: string }>();
  const [tripType, setTripType] = useState<TripType>(() => {
    if (params.trip === "MORNING" || params.trip === "EVENING") {
      return params.trip;
    }
    return new Date().getHours() < 12 ? "MORNING" : "EVENING";
  });
  const [items, setItems] = useState<RouteScheduleCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorKind, setErrorKind] = useState<"network" | "generic" | null>(null);

  const loadSchedules = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorKind(null);

    try {
      const today = getTodayIso();
      const [routes, buses] = await Promise.all([getRoutes(), getBuses()]);
      const busMap = new Map(buses.map((b) => [b.id, b.busNumber]));
      const activeRoutes = routes.filter((r) => r.active);

      const cards = await Promise.all(
        activeRoutes.map(async (route): Promise<RouteScheduleCard> => {
          const [schedList, live, activeTrip, mStops, eStops] = await Promise.all([
            getSchedules(route.id, today, today).catch(
              (): ScheduleResponse[] => []
            ),
            getLiveLocationByRoute(route.id).catch(() => null),
            getActiveTrip(route.id).catch(() => null),
            getRouteStops(route.id, "MORNING").catch(() => []),
            getRouteStops(route.id, "EVENING").catch(() => []),
          ]);

          const sched = schedList[0] ?? null;
          const mSorted = [...mStops].sort(
            (a, b) => a.sequenceOrder - b.sequenceOrder
          );
          const eSorted = [...eStops].sort(
            (a, b) => a.sequenceOrder - b.sequenceOrder
          );

          const mStart =
            sched?.morningStart ?? mSorted[0]?.morningTime ?? null;
          const mEnd =
            sched?.morningEnd ??
            mSorted[mSorted.length - 1]?.morningTime ??
            null;
          const eStart =
            sched?.eveningStart ?? eSorted[0]?.eveningTime ?? null;
          const eEnd =
            sched?.eveningEnd ??
            eSorted[eSorted.length - 1]?.eveningTime ??
            null;

          return {
            routeId: route.id,
            routeName: route.name,
            busNumber: busMap.get(route.busId) ?? String(route.id),
            morningStart: mStart,
            morningEnd: mEnd,
            eveningStart: eStart,
            eveningEnd: eEnd,
            runningToday: sched ? sched.running : true,
            live,
            activeTrip,
          };
        })
      );

      setItems(cards);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setErrorKind("network");
      } else {
        setErrorKind("generic");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSchedules(false);
    }, [loadSchedules])
  );

  const nowHms = useMemo(() => getNowHms(), [items, tripType]);

  const computeStatus = (card: RouteScheduleCard): ScheduleStatus => {
    if (card.activeTrip && card.activeTrip.tripType === tripType) {
      const fresh = Boolean(
        card.live && !card.live.stale && card.live.ageSeconds < 30
      );
      return fresh ? "running" : "signal_lost";
    }
    if (!card.runningToday) return "not_running";
    const start = tripType === "MORNING" ? card.morningStart : card.eveningStart;
    const end = tripType === "MORNING" ? card.morningEnd : card.eveningEnd;
    if (!start || !end) return "not_running";
    if (nowHms < start) return "not_started";
    if (nowHms > end) return "ended";
    return "not_started";
  };

  const renderChip = (status: ScheduleStatus) => {
    if (status === "running") {
      return (
        <View style={[styles.chip, { backgroundColor: "#E8F9EF" }]}>
          <View style={[styles.chipDot, { backgroundColor: "#14B85A" }]} />
          <Text
            style={[
              styles.chipText,
              { color: "#14804A", fontFamily: bodyFont },
            ]}
          >
            {t("scheduleRunning")}
          </Text>
        </View>
      );
    }
    if (status === "signal_lost") {
      return (
        <View style={[styles.chip, { backgroundColor: "#FEF3C7" }]}>
          <View style={[styles.chipDot, { backgroundColor: "#D97706" }]} />
          <Text
            style={[
              styles.chipText,
              { color: "#B45309", fontFamily: bodyFont },
            ]}
          >
            {t("statusSignalLost")}
          </Text>
        </View>
      );
    }
    if (status === "not_started") {
      return (
        <View style={[styles.chip, { backgroundColor: "#EEF0FF" }]}>
          <Text
            style={[
              styles.chipText,
              { color: colors.electricBlue, fontFamily: bodyFont },
            ]}
          >
            {t("scheduleNotStarted")}
          </Text>
        </View>
      );
    }
    if (status === "ended") {
      return (
        <View style={[styles.chip, { backgroundColor: colors.softGrey }]}>
          <Text
            style={[
              styles.chipText,
              { color: colors.textSecondary, fontFamily: bodyFont },
            ]}
          >
            {t("scheduleEnded")}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.chip, { backgroundColor: colors.errorBg }]}>
        <Text
          style={[
            styles.chipText,
            { color: colors.error, fontFamily: bodyFont },
          ]}
        >
          {t("scheduleNotRunning")}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.headerWrap}>
        <SunriseBackground>{null}</SunriseBackground>
        <SafeAreaView edges={["top"]} style={styles.headerContent}>
          <Text style={styles.headerTitle}>{t("scheduleTitle")}</Text>
          <View style={styles.switchPill}>
            {(["MORNING", "EVENING"] as const).map((mode) => {
              const active = tripType === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setTripType(mode);
                  }}
                  style={[
                    styles.switchBtn,
                    active && styles.switchBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.switchText,
                      { fontFamily: bodyFont },
                      active && styles.switchTextActive,
                    ]}
                  >
                    {mode === "MORNING"
                      ? t("scheduleMorning")
                      : t("scheduleEvening")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSchedules(true)}
              tintColor={colors.deepOrange}
            />
          }
        >
          {loading ? (
            <View style={styles.skeletonList}>
              {[0, 1, 2].map((idx) => (
                <View key={idx} style={styles.skeletonCard}>
                  <View style={styles.skeletonBadge} />
                  <View style={styles.skeletonLines}>
                    <View style={styles.skeletonLineWide} />
                    <View style={styles.skeletonLineShort} />
                  </View>
                </View>
              ))}
            </View>
          ) : errorKind ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>
                {errorKind === "network"
                  ? t("trackNoInternetTitle")
                  : t("trackErrorTitle")}
              </Text>
              <Text style={[styles.stateSub, { fontFamily: bodyFont }]}>
                {errorKind === "network"
                  ? t("trackNoInternetSub")
                  : t("trackErrorSub")}
              </Text>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  loadSchedules(false);
                }}
                style={styles.retryShadow}
              >
                <LinearGradient
                  colors={gradients.button.colors}
                  start={gradients.button.start}
                  end={gradients.button.end}
                  style={styles.retryBtn}
                >
                  <Text style={[styles.retryText, { fontFamily: bodyFont }]}>
                    {t("retryBtn")}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIcon}>
                <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M4 16V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10M4 12h16M7 16v2M17 16v2"
                    stroke={colors.deepOrange}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </View>
              <Text style={styles.stateTitle}>{t("scheduleEmptyTitle")}</Text>
              <Text style={[styles.stateSub, { fontFamily: bodyFont }]}>
                {t("scheduleEmptySub")}
              </Text>
            </View>
          ) : (
            items.map((card) => {
              const start =
                tripType === "MORNING" ? card.morningStart : card.eveningStart;
              const end =
                tripType === "MORNING" ? card.morningEnd : card.eveningEnd;
              const timeLabel =
                start && end
                  ? `${formatTime12h(start)} – ${formatTime12h(end)}`
                  : t("scheduleNoTimes");
              const status = computeStatus(card);

              return (
                <View key={card.routeId} style={styles.routeCard}>
                  <View style={styles.busBadge}>
                    <Text numberOfLines={1} style={styles.busBadgeText}>
                      {card.busNumber}
                    </Text>
                  </View>
                  <View style={styles.cardMid}>
                    <Text style={styles.routeName}>{card.routeName}</Text>
                    <Text style={[styles.timeText, { fontFamily: bodyFont }]}>
                      {timeLabel}
                    </Text>
                    <View style={styles.chipRow}>{renderChip(status)}</View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <BottomTabBar active="schedule" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.deepOrange },
  headerWrap: { overflow: "hidden", paddingBottom: spacing.lg },
  headerContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  headerTitle: {
    ...typography.headline,
    color: colors.white,
  },
  switchPill: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: radii.pill,
    padding: 4,
    gap: 4,
  },
  switchBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  switchBtnActive: {
    backgroundColor: colors.white,
    ...shadows.soft,
  },
  switchText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.white,
  },
  switchTextActive: {
    color: colors.deepNavy,
  },
  sheet: {
    flex: 1,
    backgroundColor: "#F6F5FB",
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: "hidden",
  },
  listContent: {
    padding: spacing.pageMargin,
    gap: 12,
    paddingBottom: spacing.xl,
  },
  routeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  busBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#FFF3E8",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  busBadgeText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 17,
    color: colors.deepOrange,
  },
  cardMid: { flex: 1, gap: 4 },
  routeName: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.deepNavy,
  },
  timeText: {
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  chipRow: {
    flexDirection: "row",
    marginTop: 4,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 13, fontWeight: "700" },
  skeletonList: { gap: 12 },
  skeletonCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  skeletonBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#ECEAF5",
  },
  skeletonLines: { flex: 1, gap: 8 },
  skeletonLineWide: {
    height: 16,
    width: "70%",
    borderRadius: 8,
    backgroundColor: "#ECEAF5",
  },
  skeletonLineShort: {
    height: 14,
    width: "45%",
    borderRadius: 8,
    backgroundColor: "#F2F0F9",
  },
  stateCard: {
    padding: spacing.lg,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    gap: 10,
    ...shadows.soft,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.deepNavy,
    textAlign: "center",
  },
  stateSub: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: "center",
  },
  retryShadow: {
    width: "100%",
    borderRadius: radii.pill,
    marginTop: 4,
    ...shadows.orangeGlow,
  },
  retryBtn: {
    height: 52,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  retryText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.white,
  },
});
