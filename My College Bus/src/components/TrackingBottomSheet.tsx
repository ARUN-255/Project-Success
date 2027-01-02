import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { formatTime12h, type LiveLocationResponse } from "@/api/location";
import type { RouteStop, TripType } from "@/api/routes";
import { AdBanner } from "@/components/AdBanner";
import { useLanguage } from "@/i18n";
import { colors, fonts, radii, shadows, spacing } from "@/theme";
import type { EtaDetails } from "@/utils/polyline";

type Props = {
  tripType: TripType;
  tripEnded: boolean;
  live: LiveLocationResponse | null;
  firstStopTime: string;
  studentStop: RouteStop | null;
  studentStopId: number | null;
  passedStudentStop: boolean;
  reachedDestination: boolean;
  etaDetails: EtaDetails | null;
  stopEtas?: Record<number, EtaDetails>;
  finalStopEta?: {
    stopName: string;
    arrivalTimeLabel: string;
    statusKind: EtaDetails["statusKind"];
    lateMinutes: number;
  } | null;
  directDistLabel: string | null;
  nextStop: RouteStop | null;
  stops: RouteStop[];
  followBus: boolean;
  showMyStop: boolean;
  onRecenter: () => void;
  onMyStop: () => void;
  onBusNotRunning?: () => void;
  requestLoading?: boolean;
};

const SPRING_CONFIG = { damping: 22, stiffness: 220, mass: 0.8 };

export function TrackingBottomSheet({
  tripType,
  tripEnded,
  live,
  firstStopTime,
  studentStop,
  studentStopId,
  passedStudentStop,
  reachedDestination,
  etaDetails,
  stopEtas = {},
  finalStopEta = null,
  directDistLabel,
  nextStop,
  stops,
  followBus,
  showMyStop,
  onRecenter,
  onMyStop,
  onBusNotRunning,
  requestLoading = false,
}: Props) {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const baseCollapsed = !live && !tripEnded && onBusNotRunning ? 285 : 235;
  const collapsedH = Math.max(baseCollapsed, Math.min(310, Math.round(winH * 0.32))) + insets.bottom;
  const halfH = Math.round(winH * 0.49);
  const expandedH = Math.round(winH * 0.78);

  const [snapIndex, setSnapIndex] = useState<0 | 1 | 2>(0);
  const sheetH = useSharedValue(collapsedH);
  const startH = useSharedValue(collapsedH);
  const scrollY = useSharedValue(0);
  const draggingListSheet = useSharedValue(false);

  const canExpand = Boolean(live && !tripEnded && stops.length > 0);

  useEffect(() => {
    if (!canExpand) {
      sheetH.value = withSpring(collapsedH, SPRING_CONFIG);
      setSnapIndex(0);
    }
  }, [canExpand, collapsedH, sheetH]);

  const snapToIndex = (idx: 0 | 1 | 2) => {
    const targets = [collapsedH, halfH, expandedH];
    sheetH.value = withSpring(targets[idx], SPRING_CONFIG);
    setSnapIndex(idx);
  };

  const resolveSnapIndex = (current: number, start: number, velocityY: number): 0 | 1 | 2 => {
    "worklet";
    const points = [collapsedH, halfH, expandedH];
    let startIdx = 0;
    let minStartDiff = Math.abs(start - points[0]);
    for (let i = 1; i < 3; i++) {
      const d = Math.abs(start - points[i]);
      if (d < minStartDiff) {
        minStartDiff = d;
        startIdx = i;
      }
    }

    if (velocityY < -450) {
      return Math.min(2, startIdx + 1) as 0 | 1 | 2;
    }
    if (velocityY > 450) {
      return Math.max(0, startIdx - 1) as 0 | 1 | 2;
    }

    let nearest = 0;
    let minDiff = Math.abs(current - points[0]);
    for (let i = 1; i < 3; i++) {
      const d = Math.abs(current - points[i]);
      if (d < minDiff) {
        minDiff = d;
        nearest = i;
      }
    }
    return nearest as 0 | 1 | 2;
  };

  const headerPan = Gesture.Pan()
    .enabled(canExpand)
    .activeOffsetY([-6, 6])
    .onStart(() => {
      startH.value = sheetH.value;
    })
    .onUpdate((e) => {
      const next = startH.value - e.translationY;
      sheetH.value = Math.max(collapsedH, Math.min(expandedH, next));
    })
    .onEnd((e) => {
      const targetIdx = resolveSnapIndex(sheetH.value, startH.value, e.velocityY);
      const targets = [collapsedH, halfH, expandedH];
      sheetH.value = withSpring(targets[targetIdx], SPRING_CONFIG);
      runOnJS(setSnapIndex)(targetIdx);
    });

  const listPan = Gesture.Pan()
    .enabled(canExpand)
    .activeOffsetY([-8, 8])
    .onStart(() => {
      startH.value = sheetH.value;
      draggingListSheet.value = false;
    })
    .onUpdate((e) => {
      const atTop = scrollY.value <= 1;
      if (!draggingListSheet.value) {
        if ((atTop && e.translationY > 0) || (sheetH.value < expandedH - 4 && e.translationY < 0)) {
          draggingListSheet.value = true;
        }
      }
      if (draggingListSheet.value) {
        const next = startH.value - e.translationY;
        sheetH.value = Math.max(collapsedH, Math.min(expandedH, next));
      }
    })
    .onEnd((e) => {
      if (!draggingListSheet.value) return;
      const targetIdx = resolveSnapIndex(sheetH.value, startH.value, e.velocityY);
      const targets = [collapsedH, halfH, expandedH];
      sheetH.value = withSpring(targets[targetIdx], SPRING_CONFIG);
      runOnJS(setSnapIndex)(targetIdx);
    });

  const nativeScroll = Gesture.Native();
  const combinedListGesture = Gesture.Simultaneous(listPan, nativeScroll);

  const animatedSheetStyle = useAnimatedStyle(() => ({
    height: sheetH.value,
  }));

  const showTimeline = canExpand && snapIndex > 0;
  const nextIdx = nextStop
    ? stops.findIndex((s) => s.stopId === nextStop.stopId)
    : -1;

  return (
    <View style={styles.sheetOuter} pointerEvents="box-none">
      <View style={styles.floatingRow} pointerEvents="box-none">
        <View style={styles.leftSlot} pointerEvents="box-none">
          {live && !tripEnded && !live.stale ? (
            <View
              style={[
                styles.speedBadge,
                {
                  borderColor:
                    live.speedKmh >= 80
                      ? colors.error
                      : live.speedKmh > 55
                      ? "#FF8A00"
                      : "#14B85A",
                },
              ]}
            >
              <Text
                style={[
                  styles.speedValue,
                  live.speedKmh >= 80 && styles.speedValueFast,
                ]}
              >
                {Math.max(0, Math.round(live.speedKmh))}
              </Text>
              <Text style={[styles.speedUnit, { fontFamily: bodyFont }]}>
                {t("trackSpeedUnit")}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.floatingControls} pointerEvents="box-none">
          {!followBus ? (
            <Pressable onPress={onRecenter} style={styles.controlPill}>
              <Text style={[styles.controlText, { fontFamily: bodyFont }]}>
                {t("trackRecenterBtn")}
              </Text>
            </Pressable>
          ) : null}
          {showMyStop ? (
            <Pressable onPress={onMyStop} style={styles.controlPill}>
              <Text style={[styles.controlText, { fontFamily: bodyFont }]}>
                {t("trackMyStopBtn")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Animated.View
        style={[
          styles.bottomSheet,
          { paddingBottom: Math.max(spacing.md, insets.bottom) },
          animatedSheetStyle,
        ]}
      >
      <View style={styles.sheetInner}>
      <GestureDetector gesture={headerPan}>
        <View style={styles.dragHeader}>
          <View style={styles.handle} />

          {tripEnded ? (
            <View style={styles.tripEndedRow}>
              <View style={styles.tripEndedIcon}>
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M6 12.5L10 16.5L18 8.5"
                    stroke="#14B85A"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </View>
              <View style={styles.tripEndedTextWrap}>
                <Text style={styles.sheetHeading}>{t("trackTripEndedTitle")}</Text>
                <Text style={[styles.sheetSub, { fontFamily: bodyFont }]}>
                  {t("trackTripEndedSub")}
                </Text>
              </View>
            </View>
          ) : !live ? (
            <View style={styles.notStartedWrap}>
              <View style={styles.notStartedHeader}>
                <Text style={styles.sheetHeading}>{t("trackNotStartedTitle")}</Text>
                <View style={styles.schedBadge}>
                  <Text style={[styles.schedBadgeText, { fontFamily: bodyFont }]}>
                    {t("trackScheduledChip")}
                  </Text>
                </View>
              </View>
              {firstStopTime ? (
                <Text style={[styles.schedStartText, { fontFamily: bodyFont }]}>
                  {t("trackScheduledStartPrefix")}
                  {firstStopTime}
                </Text>
              ) : null}
              <View style={styles.waitNoteBox}>
                <Text style={[styles.waitNoteText, { fontFamily: bodyFont }]}>
                  {t("trackWaitDriverNote")}
                </Text>
              </View>
              {onBusNotRunning ? (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onBusNotRunning();
                  }}
                  disabled={requestLoading}
                  style={[styles.notRunningBtn, requestLoading && { opacity: 0.6 }]}
                >
                  <Text style={[styles.notRunningBtnText, { fontFamily: bodyFont }]}>
                    {t("reqNotRunningBtn")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.liveHeaderContent}>
              {studentStop ? (
                <View style={styles.etaCard}>
                  <Text style={[styles.etaStopLabel, { fontFamily: bodyFont }]}>
                    {t("toStopPrefix")}
                    {studentStop.stopName}
                    {t("yourStopSuffix")}
                  </Text>

                  {live.stale ? (
                    <Text style={[styles.staleLine, { fontFamily: bodyFont }]}>
                      {t("trackUpdatedPrefix")}
                      {live.ageSeconds}
                      {t("trackUpdatedSuffix")}
                    </Text>
                  ) : passedStudentStop ? (
                    <Text style={styles.passedText}>{t("trackPassedYourStop")}</Text>
                  ) : etaDetails ? (
                    <>
                      <View style={styles.etaRow}>
                        <Text style={styles.etaBig}>
                          {t("trackAboutPrefix")}
                          {etaDetails.minutes} {t("trackMinUnit")}
                        </Text>

                        <View
                          style={[
                            styles.etaStatusChip,
                            etaDetails.statusKind === "late_amber"
                              ? styles.chipAmberBg
                              : etaDetails.statusKind === "late_red"
                              ? styles.chipRedBg
                              : styles.chipGreenBg,
                          ]}
                        >
                          <View
                            style={[
                              styles.chipDot,
                              {
                                backgroundColor:
                                  etaDetails.statusKind === "late_amber"
                                    ? "#F59E0B"
                                    : etaDetails.statusKind === "late_red"
                                    ? colors.error
                                    : "#14B85A",
                              },
                            ]}
                          />
                          <Text
                            style={[
                              styles.etaStatusText,
                              {
                                fontFamily: bodyFont,
                                color:
                                  etaDetails.statusKind === "late_amber"
                                    ? "#B45309"
                                    : etaDetails.statusKind === "late_red"
                                    ? colors.error
                                    : "#14B85A",
                              },
                            ]}
                          >
                            {etaDetails.statusKind === "early"
                              ? t("trackEarly")
                              : etaDetails.statusKind === "ontime"
                              ? t("trackOnTime")
                              : `${etaDetails.lateMinutes}${t("trackLateSuffix")}`}
                          </Text>
                        </View>
                      </View>

                      <Text style={[styles.arrivalTimeText, { fontFamily: bodyFont }]}>
                        {t("trackArrivesAtPrefix")}
                        {etaDetails.arrivalTimeLabel}
                      </Text>

                      {directDistLabel ? (
                        <Text style={[styles.metaLine, { fontFamily: bodyFont }]}>
                          {directDistLabel}
                          {t("trackAwayUpdatedMid")}
                          {live.ageSeconds}
                          {t("trackUpdatedSuffix")}
                        </Text>
                      ) : null}
                    </>
                  ) : null}
                  {finalStopEta && studentStop.stopName !== finalStopEta.stopName ? (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.finalEtaLine,
                        { fontFamily: bodyFont },
                        finalStopEta.statusKind === "late_red"
                          ? styles.etaRed
                          : finalStopEta.statusKind === "late_amber"
                          ? styles.etaAmber
                          : styles.etaGreen,
                      ]}
                    >
                      {finalStopEta.stopName} · est. {finalStopEta.arrivalTimeLabel}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {nextStop ? (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    snapToIndex(snapIndex === 0 ? 2 : 0);
                  }}
                  style={styles.nextStopBar}
                >
                  <Text numberOfLines={1} style={[styles.nextStopText, { fontFamily: bodyFont }]}>
                    {t("trackNextPrefix")}
                    {nextStop.stopName}
                  </Text>
                  <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                    <Path
                      d={
                        snapIndex > 0
                          ? "M4.5 6.75L9 11.25L13.5 6.75"
                          : "M4.5 11.25L9 6.75L13.5 11.25"
                      }
                      stroke={colors.deepOrange}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </GestureDetector>

      {showTimeline ? (
        <GestureDetector gesture={combinedListGesture}>
          <ScrollView
            style={styles.stopsScroll}
            contentContainerStyle={styles.stopsScrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollY.value = e.nativeEvent.contentOffset.y;
            }}
          >
            {stops.map((s, idx) => {
              const isMine = s.stopId === studentStopId;
              const isNext = nextIdx >= 0 && idx === nextIdx;
              const isPassed = nextIdx >= 0 && idx < nextIdx;
              const isFirst = idx === 0;
              const isLast = idx === stops.length - 1;
              const topPassed = nextIdx >= 0 && idx <= nextIdx;
              const bottomPassed = nextIdx >= 0 && idx < nextIdx;
              const timeStr = formatTime12h(
                tripType === "EVENING" ? s.eveningTime : s.morningTime
              );
              return (
                <View
                  key={s.stopId}
                  style={[styles.timelineRow, isNext && styles.timelineRowNext]}
                >
                  <View style={styles.timelineRail}>
                    {!isFirst ? (
                      <View
                        style={[
                          styles.railSegment,
                          styles.railTop,
                          topPassed ? styles.railPassed : styles.railUpcoming,
                        ]}
                      />
                    ) : null}
                    {!isLast ? (
                      <View
                        style={[
                          styles.railSegment,
                          styles.railBottom,
                          bottomPassed ? styles.railPassed : styles.railUpcoming,
                        ]}
                      />
                    ) : null}
                    {isNext ? (
                      <View style={styles.timelineDotNext}>
                        <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                          <Path
                            d="M2.5 6H9.5M6.5 3L9.5 6L6.5 9"
                            stroke={colors.white}
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.timelineDot,
                          isPassed && styles.timelineDotPassed,
                          isMine && styles.timelineDotMine,
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.timelineNameWrap}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.timelineName,
                        { fontFamily: bodyFont },
                        isPassed && styles.timelineNamePassed,
                        isNext && styles.timelineNameNext,
                        isMine && styles.timelineNameMine,
                      ]}
                    >
                      {s.stopName}
                    </Text>
                    {isMine ? (
                      <View style={styles.youTag}>
                        <Text style={[styles.youTagText, { fontFamily: bodyFont }]}>
                          {t("trackYouBadge")}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {(() => {
                    const liveEta = !isPassed ? stopEtas[s.stopId] : undefined;
                    const showLive =
                      Boolean(liveEta) &&
                      liveEta!.arrivalTimeLabel !== timeStr;
                    const liveColor =
                      liveEta?.statusKind === "late_red"
                        ? styles.etaRed
                        : liveEta?.statusKind === "late_amber"
                        ? styles.etaAmber
                        : styles.etaGreen;
                    return (
                      <View style={styles.timelineTimesWrap}>
                        <Text
                          style={[
                            styles.timelineTime,
                            { fontFamily: bodyFont },
                            showLive && styles.timelineTimeStriked,
                            !showLive && isNext && styles.timelineTimeNext,
                          ]}
                        >
                          {timeStr}
                        </Text>
                        {showLive && liveEta ? (
                          <Text
                            style={[
                              styles.timelineTimeLive,
                              { fontFamily: bodyFont },
                              liveColor,
                            ]}
                          >
                            {liveEta.arrivalTimeLabel}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })()}
                </View>
              );
            })}
          </ScrollView>
        </GestureDetector>
      ) : null}
      <View style={styles.pinnedAdWrap} pointerEvents="none">
        <AdBanner compact />
      </View>
      </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetOuter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
  floatingRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    marginBottom: 10,
  },
  leftSlot: {
    alignItems: "flex-start",
  },
  speedBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.white,
    borderWidth: 3.5,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  speedValue: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 21,
    lineHeight: 23,
    color: colors.deepNavy,
    fontVariant: ["tabular-nums"],
  },
  speedValueFast: {
    color: colors.error,
  },
  speedUnit: {
    fontSize: 13,
    lineHeight: 15,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  floatingControls: {
    gap: 8,
    alignItems: "flex-end",
  },
  controlPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  controlText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.deepNavy,
  },
  bottomSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: 10,
    ...shadows.sheet,
  },
  sheetInner: {
    flex: 1,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 8,
  },
  dragHeader: {
    gap: 10,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderLight,
    alignSelf: "center",
  },
  tripEndedRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 6 },
  tripEndedIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#E8F9EF",
    alignItems: "center",
    justifyContent: "center",
  },
  tripEndedTextWrap: { flex: 1, gap: 2 },
  sheetHeading: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 22,
    lineHeight: 26,
    color: colors.deepNavy,
  },
  sheetSub: { fontSize: 15, color: colors.textSecondary },
  notStartedWrap: { gap: 8, paddingVertical: 4 },
  notStartedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  schedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: "#F4F2FA",
  },
  schedBadgeText: { fontSize: 13, fontWeight: "700", color: colors.electricBlue },
  schedStartText: { fontSize: 18, fontWeight: "700", color: colors.deepOrange },
  waitNoteBox: {
    padding: 12,
    borderRadius: radii.card,
    backgroundColor: "#FFF3E8",
    borderWidth: 1,
    borderColor: "#FFD8B8",
  },
  waitNoteText: { fontSize: 15, color: colors.deepNavy },
  liveHeaderContent: { gap: 10 },
  etaCard: {
    padding: 14,
    borderRadius: radii.card,
    backgroundColor: "#F4F2FA",
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 4,
  },
  etaStopLabel: { fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  etaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  etaBig: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 32,
    lineHeight: 38,
    color: colors.deepNavy,
    fontVariant: ["tabular-nums"],
  },
  etaStatusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipGreenBg: { backgroundColor: "#E8F9EF" },
  chipAmberBg: { backgroundColor: "#FEF3C7" },
  chipRedBg: { backgroundColor: "#FFF1F2" },
  etaStatusText: { fontSize: 13, fontWeight: "700" },
  arrivalTimeText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.deepNavy,
    fontVariant: ["tabular-nums"],
  },
  metaLine: {
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  staleLine: {
    fontSize: 16,
    fontWeight: "700",
    color: "#D97706",
    fontVariant: ["tabular-nums"],
  },
  passedText: { fontFamily: fonts.headingExtraBold, fontSize: 20, color: colors.deepNavy },
  nextStopBar: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radii.card,
    backgroundColor: "#FFF3E8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  nextStopText: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.deepNavy },
  stopsScroll: { flex: 1 },
  stopsScrollContent: { paddingBottom: 12 },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 42,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  timelineRowNext: {
    backgroundColor: "#FFF3E8",
  },
  timelineRail: {
    width: 24,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
  },
  railSegment: {
    position: "absolute",
    width: 2.5,
  },
  railTop: { top: 0, bottom: "50%" },
  railBottom: { top: "50%", bottom: 0 },
  railPassed: { backgroundColor: colors.deepOrange },
  railUpcoming: { backgroundColor: colors.borderLight },
  timelineDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.deepNavy,
    zIndex: 1,
  },
  timelineDotPassed: { borderColor: "#9CA3AF" },
  timelineDotMine: { borderColor: colors.deepOrange, borderWidth: 3 },
  timelineDotNext: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.deepOrange,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  timelineNameWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  timelineName: { flexShrink: 1, fontSize: 15, color: colors.deepNavy },
  timelineNamePassed: { color: colors.textSecondary },
  timelineNameNext: { fontWeight: "700", color: colors.deepOrange },
  timelineNameMine: { fontWeight: "700", color: colors.deepNavy },
  youTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
    flexShrink: 0,
  },
  youTagText: { fontSize: 12, fontWeight: "700", color: colors.deepOrange },
  pinnedAdWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 8,
    marginTop: 4,
  },
  finalEtaLine: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  timelineTimesWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  timelineTimeStriked: {
    textDecorationLine: "line-through",
    opacity: 0.7,
  },
  timelineTimeLive: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  etaRed: { color: colors.error },
  etaAmber: { color: "#D97706" },
  etaGreen: { color: "#14B85A" },
  notRunningBtn: {
    marginTop: 4,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    alignItems: "center",
    justifyContent: "center",
  },
  notRunningBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.error,
    textAlign: "center",
  },
  timelineTime: {
    fontSize: 14,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
    flexShrink: 0,
  },
  timelineTimeNext: {
    fontWeight: "700",
    color: colors.deepOrange,
  },
});
