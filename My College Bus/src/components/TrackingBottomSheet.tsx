import { useEffect, useRef } from "react";
import * as Haptics from "expo-haptics";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  Alert,
  Animated,
  Easing,
} from "react-native";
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
  passedMinsAgo?: number | null;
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

export function TrackingBottomSheet({
  tripType,
  tripEnded,
  live,
  firstStopTime,
  studentStop,
  studentStopId,
  passedStudentStop,
  passedMinsAgo = null,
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
  const isArrived = reachedDestination || tripEnded;
  const destName =
    stops.length > 0
      ? stops[stops.length - 1].stopName
      : tripType === "MORNING"
      ? lang === "ta"
        ? "கல்லூரி"
        : "college"
      : lang === "ta"
      ? "இலக்கு"
      : "destination";

  const arrivalScale = useRef(new Animated.Value(0.4)).current;
  const arrivalOpacity = useRef(new Animated.Value(0)).current;
  const arrivalSlide = useRef(new Animated.Value(12)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0.55)).current;
  const arrivedPlayedRef = useRef(false);

  useEffect(() => {
    if (!isArrived) {
      arrivedPlayedRef.current = false;
      arrivalScale.setValue(0.4);
      arrivalOpacity.setValue(0);
      arrivalSlide.setValue(12);
      return;
    }
    if (arrivedPlayedRef.current) return;
    arrivedPlayedRef.current = true;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    Animated.parallel([
      Animated.spring(arrivalScale, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.timing(arrivalOpacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(arrivalSlide, {
        toValue: 0,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.parallel([
        Animated.timing(pulseScale, {
          toValue: 1.9,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
      { iterations: 3 }
    ).start();
  }, [isArrived, arrivalOpacity, arrivalScale, arrivalSlide, pulseOpacity, pulseScale]);

  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const showTimeline = Boolean(live && !tripEnded && stops.length > 0);
  const nextIdx = nextStop
    ? stops.findIndex((s) => s.stopId === nextStop.stopId)
    : -1;

  // Fixed middle-box height keeps the map visible above and ad bar stationary below
  const cardBoxMaxH = showTimeline
    ? Math.max(190, Math.min(255, Math.round(winH * 0.34)))
    : undefined;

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

      <View
        style={[
          styles.bottomContainer,
          { paddingBottom: Math.max(10, insets.bottom) },
        ]}
      >
        <View style={styles.sheetInner}>
          <View style={styles.cardWithTab}>
          <Pressable
            onPress={() =>
              Alert.alert(
                "Map Attribution",
                "© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors\nPowered by MapLibre"
              )
            }
            style={styles.mapBrandTab}
            hitSlop={6}
            accessibilityLabel="Map attribution"
          >
            <Svg width={9} height={9} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z"
                fill="#1D4ED8"
              />
            </Svg>
            <Text style={[styles.mapBrandText, { fontFamily: bodyFont }]}>
              MapLibre
            </Text>
            <View style={styles.mapInfoCircle}>
              <Text style={styles.mapInfoText}>i</Text>
            </View>
          </Pressable>
          {/* Zone 2: fixed-height scrollable white card box */}
          <View
            style={[
              styles.cardBox,
              cardBoxMaxH !== undefined && { height: cardBoxMaxH },
            ]}
          >
            {isArrived ? (
              <View style={styles.arrivedCard}>
                <View style={styles.arrivedIconStage}>
                  <Animated.View
                    style={[
                      styles.arrivedPulseRing,
                      {
                        transform: [{ scale: pulseScale }],
                        opacity: pulseOpacity,
                      },
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.arrivedIconCircle,
                      { transform: [{ scale: arrivalScale }] },
                    ]}
                  >
                    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M5.5 12.5L10 17L18.5 7.5"
                        stroke="#FFFFFF"
                        strokeWidth={3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </Animated.View>
                </View>
                <Animated.View
                  style={[
                    styles.arrivedTextWrap,
                    {
                      opacity: arrivalOpacity,
                      transform: [{ translateY: arrivalSlide }],
                    },
                  ]}
                >
                  <View style={styles.arrivedPill}>
                    <View style={styles.arrivedPillDot} />
                    <Text style={[styles.arrivedPillText, { fontFamily: bodyFont }]}>
                      {lang === "ta" ? "பாதுகாப்பாக வந்தடைந்தது" : "Arrived safely"}
                    </Text>
                  </View>
                  <Text style={styles.arrivedTitle}>
                    {lang === "ta"
                      ? `பேருந்து ${destName} அடைந்தது!`
                      : `Bus reached ${destName}!`}
                  </Text>
                  <Text style={[styles.arrivedSub, { fontFamily: bodyFont }]}>
                    {tripType === "MORNING"
                      ? lang === "ta"
                        ? "இனிய நாளாக அமையட்டும்!"
                        : "Have a great day ahead!"
                      : lang === "ta"
                      ? "நாளை சந்திப்போம்!"
                      : "Drop-off complete · See you tomorrow!"}
                  </Text>
                </Animated.View>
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
              <ScrollView
                style={styles.boxScroll}
                contentContainerStyle={styles.boxScrollContent}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
              >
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
                      <>
                        <Text style={styles.passedText}>{t("trackPassedYourStop")}</Text>
                        {passedMinsAgo != null ? (
                          <Text style={[styles.passedAgoText, { fontFamily: bodyFont }]}>
                            {lang === "ta"
                              ? `சுமார் ${passedMinsAgo} நிமிடங்களுக்கு முன்பு கடந்துவிட்டது`
                              : `Crossed ~${passedMinsAgo} min ago`}
                          </Text>
                        ) : null}
                      </>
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
                  <View style={styles.nextStopBar}>
                    <Text numberOfLines={1} style={[styles.nextStopText, { fontFamily: bodyFont }]}>
                      {t("trackNextPrefix")}
                      {nextStop.stopName}
                    </Text>
                  </View>
                ) : null}

                {showTimeline ? (
                  <View style={styles.timelineList}>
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
                            ) : isPassed ? (
                              <View
                                style={[
                                  styles.timelineDotPassedCheck,
                                  isMine && styles.timelineDotMine,
                                ]}
                              >
                                <Svg width={11} height={11} viewBox="0 0 24 24" fill="none">
                                  <Path
                                    d="M5.5 12.5L10 17L18.5 7.5"
                                    stroke="#FFFFFF"
                                    strokeWidth={3.2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </Svg>
                              </View>
                            ) : (
                              <View
                                style={[
                                  styles.timelineDot,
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
                        </View>
                      );
                    })}

                    <View style={styles.loveFooter}>
                      <Text style={styles.loveFooterHero}>
                        {"Never miss\nyour bus"}
                      </Text>
                      <View style={styles.loveFooterRow}>
                        <Text style={[styles.loveFooterText, { fontFamily: bodyFont }]}>
                          Made with
                        </Text>
                        <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                          <Path
                            d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                            fill="#EF4444"
                          />
                        </Svg>
                        <Text style={[styles.loveFooterText, { fontFamily: bodyFont }]}>
                          for students
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            )}
          </View>

          </View>

          {/* Zone 3: stationary pinned ad bar below the scrollable card */}
          <View style={styles.pinnedAdWrap} pointerEvents="none">
            <AdBanner compact />
          </View>
        </View>
      </View>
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
  cardWithTab: {
    gap: 0,
  },
  mapBrandTab: {
    alignSelf: "flex-end",
    marginRight: 0,
    marginBottom: -1,
    paddingVertical: 4,
    paddingHorizontal: 9,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.borderLight,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    elevation: 0,
  },
  mapBrandText: {
    fontSize: 9,
    fontWeight: "700",
    color: colors.deepNavy,
  },
  mapInfoCircle: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1,
    borderColor: "#64748B",
    alignItems: "center",
    justifyContent: "center",
  },
  mapInfoText: {
    fontSize: 7.5,
    fontWeight: "700",
    color: "#475569",
    lineHeight: 9,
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
    marginBottom: 16,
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
  bottomContainer: {
    backgroundColor: "transparent",
    paddingHorizontal: spacing.md,
    paddingTop: 0,
  },
  sheetInner: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    gap: 6,
  },
  cardBox: {
    borderTopRightRadius: 0,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.white,
    overflow: "hidden",
    ...shadows.soft,
  },
  boxScroll: {
    flex: 1,
  },
  boxScrollContent: {
    padding: 12,
    gap: 10,
  },
  tripEndedRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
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
  notStartedWrap: { gap: 8, padding: 14 },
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
  finalEtaLine: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  nextStopBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.card,
    backgroundColor: "#FFF3E8",
    flexDirection: "row",
    alignItems: "center",
  },
  nextStopText: { flex: 1, fontSize: 15, fontWeight: "700", color: colors.deepNavy },
  timelineList: {
    paddingTop: 2,
  },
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
  timelineDotPassedCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#14B85A",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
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
  timelineTimesWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  timelineTime: {
    fontSize: 14,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  timelineTimeStriked: {
    textDecorationLine: "line-through",
    opacity: 0.7,
  },
  timelineTimeNext: {
    fontWeight: "700",
    color: colors.deepOrange,
  },
  timelineTimeLive: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  etaRed: { color: colors.error },
  etaAmber: { color: "#D97706" },
  etaGreen: { color: "#14B85A" },
  loveFooter: {
    alignItems: "flex-start",
    paddingHorizontal: 8,
    paddingTop: 28,
    paddingBottom: 18,
    gap: 8,
  },
  loveFooterHero: {
    fontSize: 38,
    fontWeight: "900",
    lineHeight: 40,
    letterSpacing: -0.8,
    color: "rgba(100, 116, 139, 0.42)",
  },
  loveFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  loveFooterText: {
    fontSize: 14,
    fontWeight: "600",
    color: "rgba(100, 116, 139, 0.78)",
    letterSpacing: 0.1,
  },
  pinnedAdWrap: {
    borderRadius: radii.card,
    overflow: "hidden",
  },
  arrivedCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  arrivedIconStage: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
  },
  arrivedPulseRing: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#14B85A",
  },
  arrivedIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#14B85A",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#14B85A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  arrivedTextWrap: {
    alignItems: "center",
    gap: 6,
  },
  arrivedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: "#ECFDF5",
  },
  arrivedPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#14B85A",
  },
  arrivedPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#059669",
  },
  arrivedTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.deepNavy,
    textAlign: "center",
  },
  arrivedSub: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
  },
  passedAgoText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
    marginTop: 2,
  },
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
});
