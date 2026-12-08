import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { formatTime12h, type LiveLocationResponse } from "@/api/location";
import type { RouteStop, TripType } from "@/api/routes";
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
  etaDetails: EtaDetails | null;
  directDistLabel: string | null;
  nextStop: RouteStop | null;
  stops: RouteStop[];
  sheetExpanded: boolean;
  onToggleExpand: () => void;
};

export function TrackingBottomSheet({
  tripType,
  tripEnded,
  live,
  firstStopTime,
  studentStop,
  studentStopId,
  passedStudentStop,
  etaDetails,
  directDistLabel,
  nextStop,
  stops,
  sheetExpanded,
  onToggleExpand,
}: Props) {
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  return (
    <SafeAreaView edges={["bottom"]} style={styles.bottomSheet}>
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
        </View>
      ) : (
        <View style={styles.liveSheetContent}>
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
            </View>
          ) : null}

          {nextStop ? (
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onToggleExpand();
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
                    sheetExpanded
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

          {sheetExpanded ? (
            <ScrollView style={styles.stopsScroll} showsVerticalScrollIndicator={false}>
              {stops.map((s) => {
                const isMine = s.stopId === studentStopId;
                const timeStr = formatTime12h(
                  tripType === "EVENING" ? s.eveningTime : s.morningTime
                );
                return (
                  <View key={s.stopId} style={styles.timelineRow}>
                    <View style={[styles.timelineDot, isMine && styles.timelineDotMine]} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.timelineName,
                        { fontFamily: bodyFont },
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
                    <Text style={[styles.timelineTime, { fontFamily: bodyFont }]}>
                      {timeStr}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bottomSheet: {
    marginTop: -24,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: 10,
    paddingBottom: spacing.md,
    gap: 10,
    ...shadows.sheet,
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
  liveSheetContent: { gap: 10 },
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
  stopsScroll: { maxHeight: 180 },
  timelineRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.deepNavy,
  },
  timelineDotMine: { borderColor: colors.deepOrange, borderWidth: 3 },
  timelineName: { flex: 1, fontSize: 15, color: colors.deepNavy },
  timelineNameMine: { fontWeight: "700" },
  youTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
  },
  youTagText: { fontSize: 13, fontWeight: "700", color: colors.deepOrange },
  timelineTime: {
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
});
