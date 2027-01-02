import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { type Href, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { ApiError } from "@/api/client";
import {
  formatTime12h,
  getLiveLocationByRoute,
  haversineDistanceMeters,
  type LiveLocationResponse,
} from "@/api/location";
import {
  type ActiveTripResponse,
  getActiveTrip,
  getBuses,
  getMyRoutePref,
  getRoutePath,
  getRoutes,
  getRouteStops,
  type RouteItem,
  type RouteStop,
  type TripType,
} from "@/api/routes";
import { getMyAnnouncements } from "@/api/me";
import { getStudent } from "@/api/session";
import { AdBanner } from "@/components/AdBanner";
import { BottomTabBar } from "@/components/BottomTabBar";
import { useLanguage } from "@/i18n";
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  syncDeviceToken,
} from "@/push/pushService";
import {
  computeEtaDetails,
  cumulativeDistancesMeters,
  decodePolyline,
  snapToPath,
  type LatLng,
} from "@/utils/polyline";
import {
  getLastSeenAnnouncementId,
  hasSeenPushExplainer,
  markPushExplainerSeen,
} from "@/utils/settings";
import {
  colors,
  fonts,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "@/theme";

type HomeData = {
  studentName: string;
  route: RouteItem | null;
  busNumber: string;
  stops: RouteStop[];
  userStop: RouteStop | null;
  live: LiveLocationResponse | null;
  activeTrip: ActiveTripResponse | null;
  tripType?: TripType;
  pathPoints?: LatLng[];
  cumDists?: number[];
  stopDistMap?: Record<number, number>;
};

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "ST";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getCurrentTripType(): TripType {
  return new Date().getHours() < 12 ? "MORNING" : "EVENING";
}

function getGreetingKey() {
  const hour = new Date().getHours();
  if (hour < 12) return "greetingMorning" as const;
  if (hour < 17) return "greetingAfternoon" as const;
  return "greetingEvening" as const;
}

export default function HomeScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();

  const [data, setData] = useState<HomeData>({
    studentName: "",
    route: null,
    busNumber: "",
    stops: [],
    userStop: null,
    live: null,
    activeTrip: null,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPushExplainer, setShowPushExplainer] = useState(false);
  const [hasUnreadAnnouncements, setHasUnreadAnnouncements] = useState(false);
  const pushCheckDoneRef = useRef(false);

  const activeRouteIdRef = useRef<number | null>(null);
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

  const fetchHomeData = useCallback(async () => {
    setErrorMsg(null);
    try {
      void Promise.all([getMyAnnouncements(lang), getLastSeenAnnouncementId()])
        .then(([anns, lastSeen]) => {
          setHasUnreadAnnouncements(anns.some((a) => a.id > lastSeen));
        })
        .catch(() => {});

      const [student, prefs, routes, buses] = await Promise.all([
        getStudent(),
        getMyRoutePref(),
        getRoutes(),
        getBuses(),
      ]);

      const tripType = getCurrentTripType();
      const pref =
        prefs.find((p) => p.tripType === tripType) ??
        prefs.find((p) => p.tripType === "MORNING") ??
        prefs[0] ??
        null;

      if (!pref || !pref.routeId || !pref.stopId) {
        activeRouteIdRef.current = null;
        setData({
          studentName: student?.name ?? "",
          route: null,
          busNumber: "",
          stops: [],
          userStop: null,
          live: null,
          activeTrip: null,
        });
        setErrorMsg(null);
        return;
      }

      const matchedRoute = routes.find((r) => r.id === pref.routeId) ?? null;
      if (!matchedRoute) {
        activeRouteIdRef.current = null;
        setData({
          studentName: student?.name ?? "",
          route: null,
          busNumber: "",
          stops: [],
          userStop: null,
          live: null,
          activeTrip: null,
        });
        setErrorMsg(null);
        return;
      }

      const matchedBus = buses.find((b) => b.id === matchedRoute.busId);
      const [initialStopsList, live, activeTrip] = await Promise.all([
        getRouteStops(matchedRoute.id, tripType),
        getLiveLocationByRoute(matchedRoute.id).catch(() => null),
        getActiveTrip(matchedRoute.id).catch(() => null),
      ]);

      const activePref =
        activeTrip?.tripType && activeTrip.tripType !== tripType
          ? prefs.find(
              (p) =>
                p.tripType === activeTrip.tripType &&
                p.routeId === matchedRoute.id
            ) ?? null
          : null;
      const effectivePref = activePref ?? pref;
      const stopsList =
        activePref && activeTrip?.tripType
          ? await getRouteStops(matchedRoute.id, activeTrip.tripType)
          : initialStopsList;

      const effectiveTripType: TripType =
        activePref && activeTrip?.tripType ? activeTrip.tripType : tripType;
      const pathResp = await getRoutePath(matchedRoute.id, effectiveTripType).catch(() => null);
      const pathPoints = pathResp?.polyline ? decodePolyline(pathResp.polyline) : [];
      const cumDists = pathPoints.length >= 2 ? cumulativeDistancesMeters(pathPoints) : [];
      const stopDistMap: Record<number, number> = {};
      for (const sp of pathResp?.stops ?? []) {
        if (sp.distanceAlongM != null) {
          stopDistMap[sp.stopId] = sp.distanceAlongM;
        }
      }

      const sortedStops = [...stopsList].sort(
        (a, b) => a.sequenceOrder - b.sequenceOrder
      );
      const userStop =
        sortedStops.find((s) => s.stopId === effectivePref.stopId) ?? null;

      activeRouteIdRef.current = userStop ? matchedRoute.id : null;
      setData({
        studentName: student?.name ?? "",
        route: matchedRoute,
        busNumber: matchedBus?.busNumber ?? String(matchedRoute.id),
        stops: sortedStops,
        userStop,
        live,
        activeTrip,
        tripType: effectiveTripType,
        pathPoints,
        cumDists,
        stopDistMap,
      });
      setErrorMsg(null);
      if (userStop && !pushCheckDoneRef.current) {
        pushCheckDoneRef.current = true;
        Promise.all([
          hasSeenPushExplainer(),
          getNotificationPermissionStatus(),
        ])
          .then(([seen, status]) => {
            if (!seen && status !== "granted") {
              setShowPushExplainer(true);
            } else if (status === "granted") {
              syncDeviceToken(lang).catch(() => {});
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setErrorMsg(t("errNetwork"));
      } else {
        setErrorMsg(t("errGeneric"));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [lang, t]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      fetchHomeData();

      const interval = setInterval(async () => {
        const routeId = activeRouteIdRef.current;
        if (!routeId) return;
        try {
          const [live, activeTrip] = await Promise.all([
            getLiveLocationByRoute(routeId).catch(() => null),
            getActiveTrip(routeId).catch(() => null),
          ]);
          if (isActive) {
            setData((prev) => ({ ...prev, live, activeTrip }));
          }
        } catch {
          // Keep last known data on auto-refresh failure
        }
      }, 15000);

      return () => {
        isActive = false;
        clearInterval(interval);
      };
    }, [fetchHomeData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchHomeData();
  };

  const firstName = data.studentName.trim().split(/\s+/)[0] ?? "";
  const greetingText = firstName
    ? `${t(getGreetingKey())}, ${firstName}`
    : t(getGreetingKey());

  const isTripActive = Boolean(data.route?.active && data.activeTrip);
  const isLiveFresh = Boolean(
    data.live && !data.live.stale && data.live.ageSeconds < 30
  );
  const isRunning = isTripActive && isLiveFresh;
  const isSignalLost = isTripActive && !isLiveFresh;

  const distanceInfo = (() => {
    if (!isRunning || !data.live || !data.userStop) {
      return { text: null as string | null, detail: null as string | null };
    }

    const unavailable = {
      text: lang === "ta" ? "தொலைவு கிடைக்கவில்லை" : "Distance unavailable",
      detail: null as string | null,
    };

    const pts = data.pathPoints ?? [];
    const cum = data.cumDists ?? [];
    const distMap = data.stopDistMap ?? {};
    const userDistM = distMap[data.userStop.stopId];
    const hasPolyline =
      pts.length >= 2 &&
      cum.length >= 2 &&
      userDistM != null &&
      Number.isFinite(userDistM);

    if (!hasPolyline) {
      // Straight-line Haversine cannot distinguish approaching vs already passed
      return unavailable;
    }

    const snapped = snapToPath(pts, cum, data.live.lat, data.live.lon, null);
    if (snapped.offRoute || !Number.isFinite(snapped.progressM)) {
      return unavailable;
    }

    const busProgM = snapped.progressM;
    const nextStopObj =
      data.stops.find((st) => {
        const d = distMap[st.stopId];
        return d != null && Number.isFinite(d) && d > busProgM + 30;
      }) ?? null;
    const headingStop = nextStopObj?.stopName ?? null;

    if (busProgM > userDistM + 60) {
      const pastMeters = Math.max(0, busProgM - userDistM);
      const rawSpeed = data.live.speedKmh ?? 0;
      const speed = Number.isFinite(rawSpeed) ? rawSpeed : 0;
      const minsAgo =
        speed >= 3 && Number.isFinite(pastMeters)
          ? Math.max(1, Math.round(((pastMeters / 1000) / speed) * 60))
          : null;
      const parts = [
        minsAgo != null ? `~${minsAgo} min ago` : null,
        headingStop ? `Heading to ${headingStop}` : null,
      ].filter(Boolean);
      return {
        text: t("trackPassedYourStop"),
        detail: parts.length > 0 ? parts.join(" · ") : null,
      };
    }

    const remainingM = Math.max(0, userDistM - busProgM);
    const speedKmh = data.live.speedKmh ?? 0;
    if (!Number.isFinite(remainingM) || !Number.isFinite(speedKmh)) {
      return unavailable;
    }

    const sched =
      data.tripType === "EVENING"
        ? data.userStop.eveningTime
        : data.userStop.morningTime;
    const eta = computeEtaDetails(remainingM, speedKmh, sched);
    const text =
      remainingM >= 1000
        ? `${(remainingM / 1000).toFixed(1)}${t("kmAwaySuffix")}`
        : `${Math.round(remainingM)}${t("mAwaySuffix")}`;
    const detailParts = [
      `est. ${eta.arrivalTimeLabel} (~${eta.minutes} min)`,
      headingStop ? `Heading to ${headingStop}` : null,
    ].filter(Boolean);
    return { text, detail: detailParts.join(" · ") };
  })();
  const distanceText = distanceInfo.text;
  const passedDetailText = distanceInfo.detail;

  const tripType = getCurrentTripType();
  const firstStopTime = formatTime12h(
    tripType === "EVENING" ? data.stops[0]?.eveningTime : data.stops[0]?.morningTime
  );
  const userStopTime = formatTime12h(
    tripType === "EVENING" ? data.userStop?.eveningTime : data.userStop?.morningTime
  );

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={["top"]} style={styles.topSafe}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.deepOrange]}
              tintColor={colors.deepOrange}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                styles.greeting,
                lang === "ta" && styles.greetingTamil,
              ]}
            >
              {greetingText}
            </Text>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/announcements" as Href);
                }}
                accessibilityRole="button"
                accessibilityLabel={t("announcementsTitle")}
                style={styles.avatar}
              >
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9ZM13.73 21a2 2 0 0 1-3.46 0"
                    stroke={colors.deepNavy}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
                {hasUnreadAnnouncements ? (
                  <View
                    style={{
                      position: "absolute",
                      top: 6,
                      right: 6,
                      width: 9,
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: colors.deepOrange,
                      borderWidth: 1.5,
                      borderColor: colors.white,
                    }}
                  />
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.replace("/profile" as Href);
                }}
                accessibilityRole="button"
                accessibilityLabel={t("tabProfile")}
              >
                <LinearGradient
                  colors={gradients.sunrise.colors}
                  locations={gradients.sunrise.locations}
                  start={gradients.sunrise.start}
                  end={gradients.sunrise.end}
                  style={styles.avatar}
                >
                  <Text style={styles.avatarText}>
                    {getInitials(data.studentName)}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>

          <AdBanner />
          {loading ? (
            <View style={styles.skeletonCard} />
          ) : errorMsg ? (
            <View style={styles.card}>
              <Text style={[styles.errorText, { fontFamily: bodyFont }]}>
                {errorMsg}
              </Text>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setLoading(true);
                  fetchHomeData();
                }}
                accessibilityRole="button"
                accessibilityLabel={t("retryBtn")}
                style={styles.outlineBtn}
              >
                <Text style={[styles.outlineBtnText, { fontFamily: bodyFont }]}>
                  {t("retryBtn")}
                </Text>
              </Pressable>
            </View>
          ) : !data.route || !data.userStop ? (
            <View style={[styles.card, styles.centeredCard]}>
              <View style={styles.iconCircle}>
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                  <Rect
                    x={5}
                    y={4}
                    width={14}
                    height={13}
                    rx={3.5}
                    stroke={colors.deepOrange}
                    strokeWidth={2}
                  />
                  <Path
                    d="M5 10.5H19"
                    stroke={colors.deepOrange}
                    strokeWidth={2}
                  />
                  <Circle cx={8.5} cy={14} r={1.2} fill={colors.deepOrange} />
                  <Circle cx={15.5} cy={14} r={1.2} fill={colors.deepOrange} />
                </Svg>
              </View>

              <View style={styles.centeredTextGroup}>
                <Text style={styles.cardHeading}>
                  {t("noRouteChosenTitle")}
                </Text>
                <Text style={[styles.cardSub, { fontFamily: bodyFont }]}>
                  {t("noRouteChosenSub")}
                </Text>
              </View>

              <Animated.View
                style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
              >
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push("/route");
                  }}
                  onPressIn={() => animateBtn(0.97)}
                  onPressOut={() => animateBtn(1)}
                  accessibilityRole="button"
                  accessibilityLabel={t("noRouteChosenTitle")}
                  style={styles.ctaShadow}
                >
                  <LinearGradient
                    colors={gradients.button.colors}
                    start={gradients.button.start}
                    end={gradients.button.end}
                    style={styles.ctaBtn}
                  >
                    <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                      {t("noRouteChosenTitle")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </Animated.View>
            </View>
          ) : !data.route.active ? (
            <View style={styles.card}>
              <View style={styles.cardTopRow}>
                <View style={styles.routeLeft}>
                  <View style={styles.badgeError}>
                    <Text style={styles.badgeErrorText}>{data.busNumber}</Text>
                  </View>
                  <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.routeTitle}>
                    {data.route.name}
                  </Text>
                </View>

                <View style={styles.chipError}>
                  <Text style={[styles.chipErrorText, { fontFamily: bodyFont }]}>
                    {t("statusNotRunningToday")}
                  </Text>
                </View>
              </View>

              <View style={styles.statusBoxError}>
                <Text style={[styles.statusBoxTitle, { fontFamily: bodyFont }]}>
                  {t("noTripPrefix")}
                  {data.busNumber}
                  {t("noTripSuffix")}
                </Text>
                <Text style={[styles.cardSub, { fontFamily: bodyFont }]}>
                  {t("checkOtherRoutes")}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/route");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("seeOtherBusesBtn")}
                style={styles.outlineBtn}
              >
                <Text style={[styles.outlineBtnText, { fontFamily: bodyFont }]}>
                  {t("seeOtherBusesBtn")}
                </Text>
              </Pressable>
            </View>
          ) : isSignalLost ? (
            <>
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.routeLeft}>
                    <View style={styles.badgeAmber}>
                      <Text style={styles.badgeAmberText}>
                        {data.busNumber}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={styles.routeTitle}
                    >
                      {data.route.name}
                    </Text>
                  </View>

                  <View style={styles.chipAmber}>
                    <View style={styles.chipDotAmber} />
                    <Text
                      style={[styles.chipAmberText, { fontFamily: bodyFont }]}
                    >
                      {t("statusSignalLost")}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoBlock}>
                  <Text style={[styles.stopLabel, { fontFamily: bodyFont }]}>
                    {t("toStopPrefix")}
                    {data.userStop.stopName}
                    {t("yourStopSuffix")}
                  </Text>
                  <Text style={[styles.signalLostText, { fontFamily: bodyFont }]}>
                    {data.live
                      ? `${t("lastSeenPrefix")}${Math.max(0, Math.round(data.live.ageSeconds))}${t("lastSeenSuffix")}`
                      : t("waitingFirstPing")}
                  </Text>
                </View>

                <Animated.View
                  style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push(
                        data?.route
                          ? {
                              pathname: "/track",
                              params: {
                                routeId: String(data.route.id),
                                trip: data.activeTrip?.tripType ?? getCurrentTripType(),
                              },
                            }
                          : "/track"
                      );
                    }}
                    onPressIn={() => animateBtn(0.97)}
                    onPressOut={() => animateBtn(1)}
                    accessibilityRole="button"
                    accessibilityLabel={t("viewRouteBtn")}
                    style={styles.ctaShadow}
                  >
                    <LinearGradient
                      colors={gradients.button.colors}
                      start={gradients.button.start}
                      end={gradients.button.end}
                      style={styles.ctaBtn}
                    >
                      <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                        {t("viewRouteBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </Animated.View>
              </View>

              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/route");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("changeRouteOrStopLink")}
                style={styles.changeLink}
              >
                <Text style={[styles.changeLinkText, { fontFamily: bodyFont }]}>
                  {t("changeRouteOrStopLink")}
                </Text>
              </Pressable>
            </>
          ) : isSignalLost ? (
            <>
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.routeLeft}>
                    <View style={styles.badgeAmber}>
                      <Text style={styles.badgeAmberText}>
                        {data.busNumber}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={styles.routeTitle}
                    >
                      {data.route.name}
                    </Text>
                  </View>

                  <View style={styles.chipAmber}>
                    <View style={styles.chipDotAmber} />
                    <Text
                      style={[styles.chipAmberText, { fontFamily: bodyFont }]}
                    >
                      {t("statusSignalLost")}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoBlock}>
                  <Text style={[styles.stopLabel, { fontFamily: bodyFont }]}>
                    {t("toStopPrefix")}
                    {data.userStop.stopName}
                    {t("yourStopSuffix")}
                  </Text>
                  <Text style={[styles.signalLostText, { fontFamily: bodyFont }]}>
                    {data.live
                      ? `${t("lastSeenPrefix")}${Math.max(0, Math.round(data.live.ageSeconds))}${t("lastSeenSuffix")}`
                      : t("waitingFirstPing")}
                  </Text>
                </View>

                <Animated.View
                  style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push(
                        data?.route
                          ? {
                              pathname: "/track",
                              params: {
                                routeId: String(data.route.id),
                                trip: data.activeTrip?.tripType ?? getCurrentTripType(),
                              },
                            }
                          : "/track"
                      );
                    }}
                    onPressIn={() => animateBtn(0.97)}
                    onPressOut={() => animateBtn(1)}
                    accessibilityRole="button"
                    accessibilityLabel={t("viewRouteBtn")}
                    style={styles.ctaShadow}
                  >
                    <LinearGradient
                      colors={gradients.button.colors}
                      start={gradients.button.start}
                      end={gradients.button.end}
                      style={styles.ctaBtn}
                    >
                      <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                        {t("viewRouteBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </Animated.View>
              </View>

              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/route");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("changeRouteOrStopLink")}
                style={styles.changeLink}
              >
                <Text style={[styles.changeLinkText, { fontFamily: bodyFont }]}>
                  {t("changeRouteOrStopLink")}
                </Text>
              </Pressable>
            </>
          ) : isRunning ? (
            <>
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.routeLeft}>
                    <LinearGradient
                      colors={gradients.sunrise.colors}
                      locations={gradients.sunrise.locations}
                      start={gradients.sunrise.start}
                      end={gradients.sunrise.end}
                      style={styles.badgeOrange}
                    >
                      <Text style={styles.badgeOrangeText}>
                        {data.busNumber}
                      </Text>
                    </LinearGradient>
                    <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.routeTitle}>
                      {data.route.name}
                    </Text>
                  </View>

                  <View style={styles.chipSuccess}>
                    <View style={styles.chipDot} />
                    <Text
                      style={[styles.chipSuccessText, { fontFamily: bodyFont }]}
                    >
                      {t("statusRunning")}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoBlock}>
                  <Text style={[styles.stopLabel, { fontFamily: bodyFont }]}>
                    {t("toStopPrefix")}
                    {data.userStop.stopName}
                    {t("yourStopSuffix")}
                  </Text>
                  <Text style={styles.bigMetric}>
                    {distanceText ?? t("statusRunning")}
                  </Text>
                  {passedDetailText ? (
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.stopLabel,
                        { fontFamily: bodyFont, marginTop: 4 },
                      ]}
                    >
                      {passedDetailText}
                    </Text>
                  ) : null}
                </View>

                <Animated.View
                  style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push(
                        data?.route
                          ? {
                              pathname: "/track",
                              params: {
                                routeId: String(data.route.id),
                                trip: data.activeTrip?.tripType ?? getCurrentTripType(),
                              },
                            }
                          : "/track"
                      );
                    }}
                    onPressIn={() => animateBtn(0.97)}
                    onPressOut={() => animateBtn(1)}
                    accessibilityRole="button"
                    accessibilityLabel={t("trackLiveBtn")}
                    style={styles.ctaShadow}
                  >
                    <LinearGradient
                      colors={gradients.button.colors}
                      start={gradients.button.start}
                      end={gradients.button.end}
                      style={styles.ctaBtn}
                    >
                      <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                        {t("trackLiveBtn")}
                      </Text>
                      <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                        <Path
                          d="M3.75 9H14.25M14.25 9L9.75 4.5M14.25 9L9.75 13.5"
                          stroke={colors.white}
                          strokeWidth={2.2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Svg>
                    </LinearGradient>
                  </Pressable>
                </Animated.View>
              </View>

              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/route");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("changeRouteOrStopLink")}
                style={styles.changeLink}
              >
                <Text style={[styles.changeLinkText, { fontFamily: bodyFont }]}>
                  {t("changeRouteOrStopLink")}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.routeLeft}>
                    <View style={styles.badgeSoftOrange}>
                      <Text style={styles.badgeSoftOrangeText}>
                        {data.busNumber}
                      </Text>
                    </View>
                    <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.routeTitle}>
                      {data.route.name}
                    </Text>
                  </View>

                  <View style={styles.chipBlue}>
                    <Text style={[styles.chipBlueText, { fontFamily: bodyFont }]}>
                      {t("statusNotStarted")}
                    </Text>
                  </View>
                </View>

                <View style={styles.infoBlock}>
                  <Text style={[styles.stopLabel, { fontFamily: bodyFont }]}>
                    {t("toStopPrefix")}
                    {data.userStop.stopName}
                    {t("yourStopSuffix")}
                  </Text>
                  {firstStopTime ? (
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.startsAtText}>
                      {t("startsAtPrefix")}
                      {firstStopTime}
                    </Text>
                  ) : null}
                  {data.userStop.typicalArrival && (data.userStop.sampleCount ?? 0) >= 5 ? (
                    <Text style={[styles.cardSub, { fontFamily: bodyFont }]}>
                      {t("usuallyArrivesAround")} {formatTime12h(data.userStop.typicalArrival)} (
                      {t("basedOnTrips").replace("{n}", String(data.userStop.sampleCount))})
                    </Text>
                  ) : userStopTime ? (
                    <Text style={[styles.cardSub, { fontFamily: bodyFont }]}>
                      {t("usuallyReachesPrefix")}
                      {userStopTime}
                    </Text>
                  ) : null}
                </View>

                <Animated.View
                  style={[styles.btnWrap, { transform: [{ scale: btnScale }] }]}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push({
                        pathname: "/stop",
                        params: {
                          routeId: String(data.route?.id ?? ""),
                          routeName: data.route?.name ?? "",
                          busNumber: data.busNumber,
                          trip: tripType,
                        },
                      });
                    }}
                    onPressIn={() => animateBtn(0.97)}
                    onPressOut={() => animateBtn(1)}
                    accessibilityRole="button"
                    accessibilityLabel={t("viewRouteBtn")}
                    style={styles.ctaShadow}
                  >
                    <LinearGradient
                      colors={gradients.button.colors}
                      start={gradients.button.start}
                      end={gradients.button.end}
                      style={styles.ctaBtn}
                    >
                      <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                        {t("viewRouteBtn")}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </Animated.View>
              </View>

              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/route");
                }}
                accessibilityRole="button"
                accessibilityLabel={t("changeRouteOrStopLink")}
                style={styles.changeLink}
              >
                <Text style={[styles.changeLinkText, { fontFamily: bodyFont }]}>
                  {t("changeRouteOrStopLink")}
                </Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <BottomTabBar active="home" />

      <Modal
        visible={showPushExplainer}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.pushBackdrop}>
          <View style={styles.pushSheet}>
            <Text style={styles.pushTitle}>{t("pushExplainerTitle")}</Text>
            <Text style={[styles.pushBody, { fontFamily: bodyFont }]}>
              {t("pushExplainerBody")}
            </Text>
            <Pressable
              onPress={async () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowPushExplainer(false);
                await markPushExplainerSeen();
                const granted = await requestNotificationPermission();
                if (granted) {
                  await syncDeviceToken(lang);
                }
              }}
              style={styles.ctaShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.pushPrimaryBtn}
              >
                <Text style={[styles.pushPrimaryText, { fontFamily: bodyFont }]}>
                  {t("pushExplainerAllowBtn")}
                </Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              onPress={async () => {
                setShowPushExplainer(false);
                await markPushExplainerSeen();
              }}
              style={styles.pushSecondaryBtn}
            >
              <Text style={[styles.pushSecondaryText, { fontFamily: bodyFont }]}>
                {t("pushExplainerNotNowBtn")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F4F2FA",
  },
  topSafe: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  greeting: {
    flex: 1,
    fontFamily: fonts.headingExtraBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
    color: colors.deepNavy,
  },
  greetingTamil: {
    fontSize: 22,
    lineHeight: 28,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.orangeGlow,
  },
  avatarText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 18,
    color: colors.white,
  },
  skeletonCard: {
    height: 240,
    borderRadius: radii.sheet,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  card: {
    width: "100%",
    padding: spacing.md,
    borderRadius: radii.sheet,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 14,
    ...shadows.soft,
  },
  centeredCard: {
    alignItems: "center",
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: "#FFF3E8",
    alignItems: "center",
    justifyContent: "center",
  },
  centeredTextGroup: {
    alignItems: "center",
    gap: 4,
  },
  cardHeading: {
    ...typography.badgeTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  cardSub: {
    ...typography.bodyMd,
    color: colors.textSecondary,
    textAlign: "left",
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  routeLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  badgeOrange: {
    width: 44,
    height: 44,
    borderRadius: radii.badge,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeOrangeText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: colors.white,
  },
  badgeSoftOrange: {
    width: 44,
    height: 44,
    borderRadius: radii.badge,
    backgroundColor: "#FFF3E8",
    borderWidth: 1,
    borderColor: "#FFD8B8",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeSoftOrangeText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: colors.deepOrange,
  },
  badgeError: {
    width: 44,
    height: 44,
    borderRadius: radii.badge,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeErrorText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: colors.error,
  },
  routeTitle: {
    flex: 1,
    fontFamily: fonts.headingBold,
    fontSize: 19,
    lineHeight: 24,
    color: colors.deepNavy,
  },
  chipSuccess: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: "#E8F9EF",
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: "#14B85A",
  },
  chipSuccessText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#14B85A",
  },
  chipBlue: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: "#EEF0FF",
  },
  chipBlueText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.electricBlue,
  },
  chipError: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.errorBg,
  },
  chipErrorText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.error,
  },
  infoBlock: {
    padding: 14,
    borderRadius: radii.card,
    backgroundColor: "#F4F2FA",
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 4,
  },
  statusBoxError: {
    padding: 14,
    borderRadius: radii.card,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    gap: 4,
  },
  statusBoxTitle: {
    ...typography.bodyLg,
    fontWeight: "700",
    color: colors.deepNavy,
  },
  stopLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  bigMetric: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 32,
    lineHeight: 38,
    color: colors.deepNavy,
    fontVariant: ["tabular-nums"],
  },
  startsAtText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 23,
    lineHeight: 28,
    color: colors.deepNavy,
    fontVariant: ["tabular-nums"],
  },
  badgeAmber: {
    width: 44,
    height: 44,
    borderRadius: radii.badge,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FDE68A",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeAmberText: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 20,
    color: "#B45309",
  },
  chipAmber: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: "#FEF3C7",
  },
  chipDotAmber: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: "#D97706",
  },
  chipAmberText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#B45309",
  },
  signalLostText: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    color: "#B45309",
    fontVariant: ["tabular-nums"],
  },
  btnWrap: {
    width: "100%",
  },
  ctaShadow: {
    borderRadius: radii.pill,
    ...shadows.orangeGlow,
  },
  ctaBtn: {
    width: "100%",
    height: 56,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: spacing.lg,
  },
  ctaText: {
    ...typography.buttonLabel,
    color: colors.white,
  },
  outlineBtn: {
    width: "100%",
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: {
    ...typography.buttonLabel,
    color: colors.deepNavy,
  },
  errorText: {
    ...typography.bodyMd,
    color: colors.error,
    textAlign: "center",
  },
  changeLink: {
    alignSelf: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  changeLinkText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.electricBlue,
  },
  pushBackdrop: {
    flex: 1,
    backgroundColor: "rgba(27, 20, 80, 0.50)",
    justifyContent: "flex-end",
  },
  pushSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    padding: spacing.lg,
    gap: 12,
    ...shadows.sheet,
  },
  pushTitle: {
    ...typography.badgeTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  pushBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: "center",
  },
  pushPrimaryBtn: {
    height: 54,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pushPrimaryText: { fontSize: 16, fontWeight: "700", color: colors.white },
  pushSecondaryBtn: {
    height: 46,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pushSecondaryText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.textSecondary,
  },
});
