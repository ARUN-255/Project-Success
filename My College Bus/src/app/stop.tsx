import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { ApiError } from "@/api/client";
import { formatTime12h } from "@/api/location";
import {
  getRouteStops,
  saveMyRoutePref,
  type RouteStop,
  type TripType,
} from "@/api/routes";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import {
  colors,
  fonts,
  gradients,
  gradientTextShadow,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";

export default function StopScreen() {
  const router = useRouter();
  const { routeId, routeName, busNumber, trip } = useLocalSearchParams<{
    routeId?: string;
    routeName?: string;
    busNumber?: string;
    trip?: string;
  }>();
  const { lang, t } = useLanguage();

  const numericRouteId = Number(routeId);
  const effectiveTrip: TripType = trip === "EVENING" ? "EVENING" : "MORNING";
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const btnScale = useRef(new Animated.Value(1)).current;
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const animateBtn = (toValue: number) => {
    Animated.spring(btnScale, {
      toValue,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();
  };

  const loadStops = useCallback(async () => {
    if (!numericRouteId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const list = await getRouteStops(numericRouteId, effectiveTrip);
      const sorted = [...list].sort(
        (a, b) => a.sequenceOrder - b.sequenceOrder
      );
      setStops(sorted);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setLoadError(t("errNetwork"));
      } else {
        setLoadError(t("errGeneric"));
      }
    } finally {
      setLoading(false);
    }
  }, [numericRouteId, effectiveTrip, t]);

  useEffect(() => {
    if (!numericRouteId) {
      router.replace("/route");
      return;
    }
    loadStops();
  }, [numericRouteId, loadStops, router]);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  const handleSave = async () => {
    if (!selectedStopId || !numericRouteId || saving) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSaveError(null);
    setSaving(true);
    try {
      await saveMyRoutePref(numericRouteId, selectedStopId, effectiveTrip);
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace("/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setSaveError(t("errNetwork"));
      } else {
        setSaveError(t("errGeneric"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <SunriseBackground style={styles.hero}>
        <SafeAreaView edges={["top"]} style={styles.heroInner}>
          <View style={styles.topRow}>
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={t("goBackA11y")}
              style={({ pressed }) => [
                styles.backBtn,
                pressed && styles.backBtnPressed,
              ]}
            >
              <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                <Path
                  d="M11.25 4.5L6.75 9L11.25 13.5"
                  stroke={colors.deepNavy}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>

            <View style={styles.progressRow} accessibilityLabel="Step 3 of 3">
              <View style={styles.progressDot} />
              <View style={styles.progressDot} />
              <View style={[styles.progressDot, styles.progressDotActive]} />
            </View>
          </View>

          <View style={styles.heroTextWrap}>
            <Text style={styles.heroTitle}>
              {effectiveTrip === "EVENING" ? t("stopEveningTitle") : t("stopTitle")}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.heroSub, { fontFamily: bodyFont }]}
            >
              {busNumber ? `${busNumber} · ` : ""}
              {routeName ?? ""}
            </Text>
          </View>
        </SafeAreaView>
      </SunriseBackground>

      <SafeAreaView edges={["bottom"]} style={styles.sheet}>
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <View style={styles.skeletonGroup}>
              <View style={styles.skeletonRow} />
              <View style={styles.skeletonRow} />
              <View style={styles.skeletonRow} />
              <View style={styles.skeletonRow} />
            </View>
          ) : loadError ? (
            <View style={styles.stateBox}>
              <Text style={[styles.stateText, { fontFamily: bodyFont }]}>
                {loadError}
              </Text>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  loadStops();
                }}
                accessibilityRole="button"
                accessibilityLabel={t("tryAgainBtn")}
                style={styles.retryBtn}
              >
                <Text style={[styles.retryText, { fontFamily: bodyFont }]}>
                  {t("tryAgainBtn")}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.timelineWrap}>
              {stops.length > 1 ? <View style={styles.trackLine} /> : null}

              {stops.map((stop, idx) => {
                const isLockedCollege =
                  effectiveTrip === "MORNING" && idx === stops.length - 1;
                const isSelected = !isLockedCollege && stop.stopId === selectedStopId;
                const timeLabel = formatTime12h(
                  effectiveTrip === "EVENING" ? stop.eveningTime : stop.morningTime
                );

                if (isLockedCollege) {
                  return (
                    <View
                      key={stop.stopId}
                      style={styles.lockedRow}
                      accessibilityState={{ disabled: true }}
                    >
                      <View style={styles.rowLeft}>
                        <View style={styles.dotSlot}>
                          <View style={styles.lockCircle}>
                            <Svg
                              width={14}
                              height={14}
                              viewBox="0 0 14 14"
                              fill="none"
                            >
                              <Rect
                                x={3}
                                y={6.2}
                                width={8}
                                height={5.5}
                                rx={1.4}
                                stroke={colors.textSecondary}
                                strokeWidth={1.4}
                              />
                              <Path
                                d="M4.8 6.2V4.7C4.8 3.5 5.8 2.5 7 2.5C8.2 2.5 9.2 3.5 9.2 4.7V6.2"
                                stroke={colors.textSecondary}
                                strokeWidth={1.4}
                                strokeLinecap="round"
                              />
                            </Svg>
                          </View>
                        </View>
                        <View style={styles.lockedNameWrap}>
                          <Text
                            style={[
                              styles.lockedName,
                              { fontFamily: bodyFont },
                            ]}
                          >
                            {stop.stopName}
                          </Text>
                          <View style={styles.collegePill}>
                            <Text
                              style={[
                                styles.collegePillText,
                                { fontFamily: bodyFont },
                              ]}
                            >
                              {t("stopCollegeBadge")}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Text style={[styles.timeMuted, { fontFamily: bodyFont }]}>
                        {timeLabel}
                      </Text>
                    </View>
                  );
                }

                if (isSelected) {
                  return (
                    <Pressable
                      key={stop.stopId}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setSelectedStopId(stop.stopId);
                        setSaveError(null);
                      }}
                      accessibilityRole="radio"
                      accessibilityLabel={`${stop.stopName}, ${timeLabel}`}
                      accessibilityState={{ checked: true }}
                      style={styles.selectedRow}
                    >
                      <View style={styles.rowLeft}>
                        <View style={styles.dotSlot}>
                          <Svg
                            width={24}
                            height={28}
                            viewBox="0 0 24 28"
                            fill="none"
                          >
                            <Path
                              d="M12 1C6.477 1 2 5.477 2 11C2 18.2 12 27 12 27C12 27 22 18.2 22 11C22 5.477 17.523 1 12 1Z"
                              fill={colors.deepOrange}
                              stroke={colors.white}
                              strokeWidth={2}
                            />
                            <Circle cx={12} cy={11} r={3.5} fill={colors.white} />
                          </Svg>
                        </View>
                        <View style={styles.selectedNameWrap}>
                          <Text style={styles.selectedName}>
                            {stop.stopName}
                          </Text>
                          <View style={styles.yourStopPill}>
                            <Text
                              style={[
                                styles.yourStopText,
                                { fontFamily: bodyFont },
                              ]}
                            >
                              {t("stopYourStopBadge")}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Text
                        style={[styles.timeSelected, { fontFamily: bodyFont }]}
                      >
                        {timeLabel}
                      </Text>
                    </Pressable>
                  );
                }

                return (
                  <Pressable
                    key={stop.stopId}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedStopId(stop.stopId);
                      setSaveError(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityLabel={`${stop.stopName}, ${timeLabel}`}
                    accessibilityState={{ checked: false }}
                    style={styles.defaultRow}
                  >
                    <View style={styles.rowLeft}>
                      <View style={styles.dotSlot}>
                        <View style={styles.hollowDot} />
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[styles.defaultName, { fontFamily: bodyFont }]}
                      >
                        {stop.stopName}
                      </Text>
                    </View>
                    <Text style={[styles.timeMuted, { fontFamily: bodyFont }]}>
                      {timeLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {saveError ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Text style={[styles.errorBannerText, { fontFamily: bodyFont }]}>
                {saveError}
              </Text>
            </View>
          ) : null}

          <Animated.View
            style={[
              styles.btnWrap,
              { transform: [{ scale: btnScale }] },
              (!selectedStopId || saving) && styles.btnDisabled,
            ]}
          >
            <Pressable
              onPress={handleSave}
              disabled={!selectedStopId || saving}
              onPressIn={() =>
                selectedStopId && !saving && animateBtn(0.97)
              }
              onPressOut={() => animateBtn(1)}
              accessibilityRole="button"
              accessibilityLabel={t("saveAndContinueBtn")}
              accessibilityState={{
                disabled: !selectedStopId || saving,
                busy: saving,
              }}
              style={styles.saveShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.saveBtn}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={[styles.saveText, { fontFamily: bodyFont }]}>
                    {t("saveAndContinueBtn")}
                  </Text>
                )}
              </LinearGradient>
            </Pressable>
          </Animated.View>

          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel={t("changeRouteLink")}
            style={styles.changeRouteBtn}
          >
            <Text style={[styles.changeRouteText, { fontFamily: bodyFont }]}>
              {t("changeRouteLink")}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  hero: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl + spacing.md,
  },
  heroInner: {
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  backBtnPressed: {
    transform: [{ scale: 0.94 }],
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  progressDot: {
    width: 28,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  progressDotActive: {
    backgroundColor: colors.white,
  },
  heroTextWrap: {
    gap: spacing.xs,
  },
  heroTitle: {
    ...typography.headline,
    color: colors.white,
    ...gradientTextShadow,
  },
  heroSub: {
    ...typography.bodyLg,
    color: colors.white,
    ...gradientTextShadow,
  },
  sheet: {
    flex: 1,
    marginTop: -spacing.xl,
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    ...shadows.sheet,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingVertical: spacing.xs,
  },
  skeletonGroup: {
    gap: 14,
  },
  skeletonRow: {
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.softGrey,
  },
  stateBox: {
    paddingVertical: spacing.xl,
    alignItems: "center",
    gap: spacing.md,
  },
  stateText: {
    ...typography.bodyMd,
    color: colors.textSecondary,
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.softGrey,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  retryText: {
    ...typography.bodyMd,
    color: colors.deepNavy,
  },
  timelineWrap: {
    position: "relative",
    gap: 12,
  },
  trackLine: {
    position: "absolute",
    left: 16,
    top: 24,
    bottom: 24,
    width: 4,
    borderRadius: 2,
    backgroundColor: colors.borderLight,
  },
  defaultRow: {
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingRight: 8,
    gap: 12,
  },
  selectedRow: {
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingRight: 12,
    borderRadius: 18,
    backgroundColor: "#FFF3E8",
    borderWidth: 2,
    borderColor: colors.deepOrange,
    gap: 8,
    ...shadows.orangeGlow,
  },
  lockedRow: {
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingRight: 8,
    gap: 12,
    opacity: 0.8,
  },
  rowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dotSlot: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  hollowDot: {
    width: 16,
    height: 16,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 3,
    borderColor: colors.deepNavy,
  },
  lockCircle: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: "#F4F2FA",
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  defaultName: {
    flex: 1,
    fontSize: 18,
    lineHeight: 24,
    color: colors.deepNavy,
  },
  selectedNameWrap: {
    flex: 1,
    gap: 4,
  },
  selectedName: {
    ...typography.cardTitle,
    color: colors.deepNavy,
  },
  yourStopPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
  },
  yourStopText: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "700",
    color: colors.white,
  },
  lockedNameWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  lockedName: {
    fontSize: 18,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  collegePill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: "#F4F2FA",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  collegePillText: {
    fontSize: 15,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  timeMuted: {
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  timeSelected: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.deepOrange,
    fontVariant: ["tabular-nums"],
  },
  footer: {
    alignItems: "center",
    gap: 12,
    paddingTop: spacing.xs,
  },
  errorBanner: {
    width: "100%",
    padding: spacing.md,
    borderRadius: radii.collegeCard,
    backgroundColor: colors.errorBg,
    borderWidth: 1.5,
    borderColor: colors.errorBorder,
  },
  errorBannerText: {
    ...typography.bodyMd,
    color: colors.error,
  },
  btnWrap: {
    width: "100%",
  },
  btnDisabled: {
    opacity: 0.45,
  },
  saveShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  saveBtn: {
    width: "100%",
    height: 60,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  saveText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  changeRouteBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  changeRouteText: {
    ...typography.caption,
    color: colors.electricBlue,
  },
});