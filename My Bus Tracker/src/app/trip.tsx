import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Location from "expo-location";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  saveActiveTripMeta,
  setLocationListener,
  startBackgroundTracking,
  stopBackgroundTracking,
} from "@/api/locationTask";
import {
  fetchRequestCount,
  fetchRouteStops,
  type RouteStop,
} from "@/api/routes";
import { endTrip, getActiveTrip } from "@/api/trips";
import { StatusChip } from "@/components/StatusChip";
import { SunriseBackground } from "@/components/SunriseBackground";
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, fonts, radius, shadows, spacing, typography } from "@/theme";
import { playSuccess, playTap } from "@/utils/feedback";

function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatTimeShort(raw: string): string {
  if (!raw) return "--:--";
  const parts = raw.split(":");
  if (parts.length < 2) return raw;
  const h = Number(parts[0]);
  const m = parts[1];
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

function formatDateEta(msFromNow: number): string {
  const d = new Date(Date.now() + msFromNow);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export default function TripRunningScreen() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const bodyFont = language === "ta" ? fonts.bodyTa : fonts.bodyEn;
  const params = useLocalSearchParams<{
    tripId: string;
    routeId: string;
    name: string;
    busNumber: string;
    tripType: "MORNING" | "EVENING";
    startedAt: string;
  }>();

  const tripId = Number(params.tripId);
  const routeId = Number(params.routeId);
  const isEvening = params.tripType === "EVENING";

  const [stops, setStops] = useState<RouteStop[]>([]);
  const [loadingStops, setLoadingStops] = useState(true);
  const [nextStopIdx, setNextStopIdx] = useState(0);
  const [atStop, setAtStop] = useState(false);
  const [reachedFinal, setReachedFinal] = useState(false);
  const [autoEndSeconds, setAutoEndSeconds] = useState(300);
  const [busCoords, setBusCoords] = useState<{
    lat: number;
    lon: number;
    avgSpeedMps: number;
  } | null>(null);
  const [gpsOk, setGpsOk] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [keepAwake, setKeepAwake] = useState(false);
  const [waitingCount, setWaitingCount] = useState(0);

  const flatListRef = useRef<FlatList<RouteStop>>(null);
  const stopsRef = useRef<RouteStop[]>([]);
  const nextStopIdxRef = useRef(0);
  const arrivedAtStopRef = useRef(false);
  const autoEndedHandled = useRef(false);
  const speedHistoryRef = useRef<number[]>([]);

  const livePulse = useRef(new Animated.Value(1)).current;
  const destScale = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    stopsRef.current = stops;
  }, [stops]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(livePulse, {
          toValue: 0.25,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(livePulse, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [livePulse]);

  const handleFinishDestination = useCallback(async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await endTrip(tripId);
    } catch {
      // already auto-ended
    } finally {
      await stopBackgroundTracking();
      setFinishing(false);
      router.replace("/routes");
    }
  }, [finishing, tripId, router]);

  useEffect(() => {
    if (!reachedFinal) return;
    playSuccess();
    Animated.spring(destScale, {
      toValue: 1,
      friction: 5,
      useNativeDriver: true,
    }).start();

    setAutoEndSeconds(300);
    const countdown = setInterval(() => {
      setAutoEndSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(countdown);
  }, [reachedFinal, destScale]);

  useEffect(() => {
    if (reachedFinal && autoEndSeconds === 0) {
      void handleFinishDestination();
    }
  }, [reachedFinal, autoEndSeconds, handleFinishDestination]);

  useEffect(() => {
    saveActiveTripMeta({
      tripId,
      routeId,
      name: params.name,
      busNumber: params.busNumber,
      tripType: params.tripType,
      startedAt: params.startedAt,
    });
  }, [tripId, routeId, params.name, params.busNumber, params.tripType, params.startedAt]);

  useEffect(() => {
    if (keepAwake) {
      activateKeepAwakeAsync("trip-running").catch(() => {});
    } else {
      deactivateKeepAwake("trip-running").catch(() => {});
    }
    return () => {
      deactivateKeepAwake("trip-running").catch(() => {});
    };
  }, [keepAwake]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        Alert.alert(t("endTripConfirmTitle"), t("tripActiveBackAlert"));
        return true;
      });
      return () => sub.remove();
    }, [t])
  );

  useEffect(() => {
    if (stops.length > 0 && nextStopIdx < stops.length) {
      try {
        flatListRef.current?.scrollToIndex({
          index: nextStopIdx,
          animated: true,
          viewPosition: 0.35,
        });
      } catch {
        // ignore if list not laid out yet
      }
    }
  }, [nextStopIdx, stops.length]);

  const handlePositionUpdate = useCallback(
    (lat: number, lon: number, speedMps: number, ok: boolean, accuracy = 20) => {
      setGpsOk(ok);
      if (accuracy > 80) {
        return;
      }

      if (speedMps > 1) {
        speedHistoryRef.current = [...speedHistoryRef.current.slice(-4), speedMps];
      }
      const hist = speedHistoryRef.current;
      const rawAvg =
        hist.length > 0
          ? hist.reduce((sum, s) => sum + s, 0) / hist.length
          : 8.33;
      const clampedSpeed = Math.min(20.8, Math.max(4.2, rawAvg));

      setBusCoords({ lat, lon, avgSpeedMps: clampedSpeed });

      const list = stopsRef.current;
      if (list.length === 0) return;

      let idx = nextStopIdxRef.current;
      if (idx >= list.length) return;

      const distToNext = distanceMeters(
        lat,
        lon,
        list[idx].latitude,
        list[idx].longitude
      );

      // Final stop triggers ONLY within 20 meters
      if (idx === list.length - 1) {
        if (distToNext <= 20) {
          setReachedFinal(true);
          setAtStop(true);
        } else {
          setAtStop(false);
        }
        return;
      }

      if (distToNext <= 150) {
        arrivedAtStopRef.current = true;
        setAtStop(true);
        return;
      }

      if (arrivedAtStopRef.current && distToNext > 200) {
        idx = Math.min(list.length - 1, idx + 1);
        nextStopIdxRef.current = idx;
        arrivedAtStopRef.current = false;
        setNextStopIdx(idx);
        setAtStop(false);
        return;
      }

      if (idx + 1 < list.length) {
        const distToFollowing = distanceMeters(
          lat,
          lon,
          list[idx + 1].latitude,
          list[idx + 1].longitude
        );
        if (distToFollowing < distToNext * 0.6 && distToNext > 400) {
          idx = idx + 1;
          nextStopIdxRef.current = idx;
          arrivedAtStopRef.current = false;
          setNextStopIdx(idx);
        }
      }

      setAtStop(false);
    },
    []
  );

  useEffect(() => {
    fetchRouteStops(routeId, isEvening)
      .then((data) => {
        stopsRef.current = data;
        setStops(data);
      })
      .catch(() => setStops([]))
      .finally(() => setLoadingStops(false));

    fetchRequestCount(routeId).then(setWaitingCount);
    const reqTimer = setInterval(() => {
      fetchRequestCount(routeId).then(setWaitingCount);
    }, 60000);
    return () => clearInterval(reqTimer);
  }, [routeId, isEvening]);

  useEffect(() => {
    const startMs = params.startedAt
      ? new Date(params.startedAt).getTime()
      : Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [params.startedAt]);

  useEffect(() => {
    let active = true;
    let fgSub: Location.LocationSubscription | null = null;

    setLocationListener(({ latitude, longitude, ok }) => {
      if (!active) return;
      handlePositionUpdate(latitude, longitude, 8.33, ok, 20);
    });

    startBackgroundTracking(
      tripId,
      t("appName"),
      `${params.name} • ${t("sharingLocation")}`
    ).catch(() => setGpsOk(false));

    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3000,
        distanceInterval: 5,
      },
      (pos) => {
        if (!active) return;
        handlePositionUpdate(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.speed ?? 0,
          true,
          pos.coords.accuracy ?? 20
        );
      }
    )
      .then((sub) => {
        if (active) {
          fgSub = sub;
        } else {
          sub.remove();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      setLocationListener(null);
      fgSub?.remove();
    };
  }, [tripId, params.name, handlePositionUpdate, t]);

  useFocusEffect(
    useCallback(() => {
      const poll = setInterval(async () => {
        if (autoEndedHandled.current) return;
        try {
          const active = await getActiveTrip(routeId);
          if (!active || active.id !== tripId) {
            autoEndedHandled.current = true;
            await stopBackgroundTracking();
            if (nextStopIdxRef.current >= Math.max(0, stopsRef.current.length - 1)) {
              setReachedFinal(true);
            } else {
              router.replace({
                pathname: "/error",
                params: { type: "auto-ended" },
              });
            }
          }
        } catch {
          // ignore transient network check
        }
      }, 30000);

      return () => clearInterval(poll);
    }, [routeId, tripId, router])
  );

  const elapsedFormatted = useMemo(() => {
    const h = String(Math.floor(elapsedSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
    const s = String(elapsedSec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [elapsedSec]);

  const countdownFormatted = useMemo(() => {
    const m = String(Math.floor(autoEndSeconds / 60)).padStart(2, "0");
    const s = String(autoEndSeconds % 60).padStart(2, "0");
    return `${m}:${s}`;
  }, [autoEndSeconds]);

  const etaMap = useMemo(() => {
    const map = new Map<number, string>();
    if (!busCoords || stops.length === 0 || nextStopIdx >= stops.length) {
      return map;
    }
    const speed = busCoords.avgSpeedMps;
    let cumMeters = distanceMeters(
      busCoords.lat,
      busCoords.lon,
      stops[nextStopIdx].latitude,
      stops[nextStopIdx].longitude
    );
    map.set(nextStopIdx, formatDateEta((cumMeters / speed) * 1000));

    for (let i = nextStopIdx + 1; i < stops.length; i++) {
      cumMeters += distanceMeters(
        stops[i - 1].latitude,
        stops[i - 1].longitude,
        stops[i].latitude,
        stops[i].longitude
      );
      map.set(i, formatDateEta((cumMeters / speed) * 1000));
    }
    return map;
  }, [busCoords, stops, nextStopIdx]);

  const handleEndTrip = () => {
    playTap();
    router.push({
      pathname: "/end-trip",
      params: {
        tripId: String(tripId),
        name: params.name,
        busNumber: params.busNumber,
        duration: elapsedFormatted,
      },
    });
  };

  if (reachedFinal) {
    const finalStopName = stops[stops.length - 1]?.stopName ?? params.name;
    return (
      <SunriseBackground>
        <StatusBar style="light" />
        <View style={styles.destHeader}>
          <View style={styles.logoWrap}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <Text
            style={styles.destTitle}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {t("reachedDestinationTitle")}
          </Text>
        </View>

        <View style={styles.destSheet}>
          <View style={styles.destInner}>
            <Animated.View
              style={[styles.destCircle, { transform: [{ scale: destScale }] }]}
            >
              <Ionicons name="checkmark" size={84} color="#FFFFFF" />
            </Animated.View>
            <Text style={[styles.destSub, { fontFamily: bodyFont }]}>
              {t("youHaveReached")}
            </Text>
            <Text style={styles.destStopName}>{finalStopName}</Text>

            <View style={styles.countdownBox}>
              <Text style={[styles.countdownText, { fontFamily: bodyFont }]}>
                {t("autoEndingIn")} {countdownFormatted}
              </Text>
            </View>

            <View style={styles.gpsRowDest}>
              <StatusChip
                label={gpsOk ? t("sharingLocation") : t("retryingLocation")}
                variant={gpsOk ? "ready" : "warning"}
              />
            </View>

            <Pressable
              onPress={() => {
                playTap();
                handleFinishDestination();
              }}
              disabled={finishing}
              accessibilityRole="button"
              accessibilityLabel={t("endTrip")}
              style={({ pressed }) => [
                styles.endButton,
                pressed && !finishing && styles.endButtonPressed,
              ]}
            >
              {finishing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text
                  style={[styles.endButtonText, { fontFamily: bodyFont }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {t("endTrip")}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </SunriseBackground>
    );
  }

  return (
    <SunriseBackground>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.routeTitle} numberOfLines={2}>
            {params.name}
          </Text>
          <View style={styles.liveBadge}>
            <Animated.View style={[styles.liveDot, { opacity: livePulse }]} />
            <Text style={[styles.liveText, { fontFamily: bodyFont }]}>
              {t("liveBadge")}
            </Text>
          </View>
        </View>

        <View style={styles.headerMetaRow}>
          <Text style={[styles.headerMeta, { fontFamily: bodyFont }]}>
            {t("busNoLabel")} : {params.busNumber} •{" "}
            {isEvening ? t("eveningTrip") : t("morningTrip")} • {elapsedFormatted}
          </Text>
          {waitingCount > 0 ? (
            <View style={styles.waitingPill}>
              <Text style={[styles.waitingText, { fontFamily: bodyFont }]}>
                {waitingCount} {t("studentsWaiting")}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.sheetInner}>
          <View style={styles.timelineBox}>
            <View style={styles.tableHeader}>
              <Text style={[styles.colHeader, styles.timeCol, { fontFamily: bodyFont }]}>
                {t("colTime")}
              </Text>
              <Text style={[styles.colHeader, styles.stopCol, { fontFamily: bodyFont }]}>
                {t("colStops")}
              </Text>
              <Text style={[styles.colHeader, styles.statusCol, { fontFamily: bodyFont }]}>
                {t("colStatus")}
              </Text>
            </View>

            {loadingStops ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color={colors.brand} />
              </View>
            ) : (
              <FlatList
                ref={flatListRef}
                data={stops}
                keyExtractor={(item) => String(item.stopId)}
                showsVerticalScrollIndicator={false}
                onScrollToIndexFailed={() => {}}
                renderItem={({ item, index }) => {
                  const isPassed = index < nextStopIdx;
                  const isNext = index === nextStopIdx;
                  const schedStr = formatTimeShort(
                    isEvening ? item.eveningTime : item.morningTime
                  );
                  const etaStr = etaMap.get(index);

                  const segMeters =
                    index > 0
                      ? distanceMeters(
                          stops[index - 1].latitude,
                          stops[index - 1].longitude,
                          item.latitude,
                          item.longitude
                        )
                      : 0;

                  const rowHeight =
                    segMeters > 5000 ? 112 : segMeters > 1000 ? 92 : 76;

                  let distToThis: number | null = null;
                  if (isNext && !atStop && busCoords) {
                    distToThis = distanceMeters(
                      busCoords.lat,
                      busCoords.lon,
                      item.latitude,
                      item.longitude
                    );
                  }

                  const showMovingBusBetween =
                    isNext && !atStop && index > 0;

                  return (
                    <View
                      style={[
                        styles.stopRow,
                        { minHeight: rowHeight },
                        isNext && styles.stopRowActive,
                      ]}
                    >
                      <View style={styles.timeColBox}>
                        <Text style={[styles.timeText, { fontFamily: bodyFont }]}>{schedStr}</Text>
                        {!isPassed && etaStr ? (
                          <Text style={[styles.etaText, { fontFamily: bodyFont }]}>{etaStr}</Text>
                        ) : null}
                      </View>

                      <View style={styles.trackCol}>
                        <View
                          style={[
                            styles.trackLineTop,
                            index === 0 && styles.trackHidden,
                            (isPassed || isNext) && styles.trackLinePassed,
                          ]}
                        />
                        {showMovingBusBetween ? (
                          <View style={styles.movingBusBadge}>
                            <MaterialCommunityIcons
                              name="bus"
                              size={16}
                              color={colors.textPrimary}
                            />
                          </View>
                        ) : null}
                        {isNext && atStop ? (
                          <View style={styles.busCircle}>
                            <MaterialCommunityIcons
                              name="bus"
                              size={18}
                              color={colors.textPrimary}
                            />
                          </View>
                        ) : (
                          <View
                            style={[
                              styles.stopDot,
                              isPassed && styles.stopDotPassed,
                              isNext && styles.stopDotNext,
                            ]}
                          />
                        )}
                        <View
                          style={[
                            styles.trackLineBottom,
                            index === stops.length - 1 && styles.trackHidden,
                            isPassed && styles.trackLinePassed,
                          ]}
                        />
                      </View>

                      <View style={styles.stopTextCol}>
                        <Text style={styles.stopName} numberOfLines={2}>
                          {item.stopName}
                        </Text>
                        {isNext && !atStop && distToThis !== null ? (
                          <Text style={[styles.distBadge, { fontFamily: bodyFont }]}>
                            {formatDistance(distToThis)} {t("awayLabel")}
                          </Text>
                        ) : null}
                      </View>

                      <Text
                        style={[
                          styles.statusText,
                          { fontFamily: bodyFont },
                          isPassed && styles.statusPassed,
                          isNext && styles.statusCurrent,
                        ]}
                        numberOfLines={2}
                        adjustsFontSizeToFit
                      >
                        {isPassed
                          ? t("statusPassed")
                          : isNext
                            ? atStop
                              ? t("statusAtStop")
                              : t("statusNext")
                            : ""}
                      </Text>
                    </View>
                  );
                }}
              />
            )}

            {!loadingStops && stops.length > 0 ? (
              <Pressable
                onPress={() => {
                  playTap();
                  try {
                    flatListRef.current?.scrollToIndex({
                      index: nextStopIdx,
                      animated: true,
                      viewPosition: 0.35,
                    });
                  } catch {
                    // ignore
                  }
                }}
                style={styles.jumpBusBtn}
              >
                <MaterialCommunityIcons
                  name="bus"
                  size={16}
                  color={colors.onBrand}
                />
                <Text style={[styles.jumpBusText, { fontFamily: bodyFont }]}>{t("jumpToBus")}</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.bottomArea}>
            <View style={styles.statusRow}>
              <View style={styles.gpsRow}>
                <StatusChip
                  label={gpsOk ? t("sharingLocation") : t("retryingLocation")}
                  variant={gpsOk ? "ready" : "warning"}
                />
              </View>

              <Pressable
                onPress={() => {
                  playTap();
                  setKeepAwake((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityLabel={t("keepScreenOn")}
                style={[
                  styles.awakePill,
                  keepAwake && styles.awakePillActive,
                ]}
              >
                <Ionicons
                  name={keepAwake ? "sunny" : "sunny-outline"}
                  size={16}
                  color={keepAwake ? colors.onBrand : colors.textPrimary}
                />
                <Text
                  style={[
                    styles.awakeText,
                    { fontFamily: bodyFont },
                    keepAwake && styles.awakeTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {t("keepScreenOn")}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleEndTrip}
              accessibilityRole="button"
              accessibilityLabel={t("endTrip")}
              style={({ pressed }) => [
                styles.endButton,
                pressed && styles.endButtonPressed,
              ]}
            >
              <Text
                style={[styles.endButtonText, { fontFamily: bodyFont }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {t("endTrip")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </SunriseBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 48,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
  },
  headerTopRow: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  routeTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 21,
    lineHeight: 27,
    color: colors.onBrand,
    flex: 1,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.success,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  liveText: {
    fontSize: 12,
    lineHeight: 16,
    color: "#FFFFFF",
  },
  headerMetaRow: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
    gap: 8,
  },
  headerMeta: {
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255,255,255,0.92)",
    flex: 1,
  },
  waitingPill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  waitingText: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.sunriseStart,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    alignItems: "center",
    ...shadows.sheet,
  },
  sheetInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    gap: spacing.md,
  },
  timelineBox: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    ...shadows.soft,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.deepNavy,
    paddingHorizontal: spacing.sm,
    paddingVertical: 11,
  },
  colHeader: {
    fontSize: 13,
    lineHeight: 18,
    color: "#FFFFFF",
  },
  timeCol: {
    width: 64,
  },
  stopCol: {
    flex: 1,
    paddingLeft: 32,
  },
  statusCol: {
    width: 64,
    textAlign: "right",
  },
  loadingBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
  },
  stopRowActive: {
    backgroundColor: colors.activeRow,
  },
  timeColBox: {
    width: 64,
    justifyContent: "center",
  },
  timeText: {
    fontSize: 13,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  etaText: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.success,
    marginTop: 2,
  },
  trackCol: {
    width: 34,
    alignItems: "center",
    alignSelf: "stretch",
    justifyContent: "center",
  },
  trackLineTop: {
    flex: 1,
    width: 4,
    backgroundColor: colors.outlineVariant,
  },
  trackLineBottom: {
    flex: 1,
    width: 4,
    backgroundColor: colors.outlineVariant,
  },
  trackLinePassed: {
    backgroundColor: colors.sunriseStart,
  },
  trackHidden: {
    backgroundColor: "transparent",
  },
  movingBusBadge: {
    position: "absolute",
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.goldenYellow,
    borderWidth: 1.5,
    borderColor: colors.deepNavy,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2,
  },
  stopDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  stopDotPassed: {
    borderColor: colors.sunriseStart,
    backgroundColor: colors.sunriseStart,
  },
  stopDotNext: {
    borderColor: colors.liveBlue,
    backgroundColor: colors.liveBlueContainer,
  },
  busCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.goldenYellow,
    borderWidth: 1.5,
    borderColor: colors.deepNavy,
    justifyContent: "center",
    alignItems: "center",
  },
  stopTextCol: {
    flex: 1,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  stopName: {
    fontFamily: fonts.headingBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  distBadge: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.liveBlue,
    marginTop: 2,
  },
  statusText: {
    width: 64,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "right",
  },
  statusPassed: {
    color: colors.success,
  },
  statusCurrent: {
    color: colors.sunriseStart,
  },
  jumpBusBtn: {
    position: "absolute",
    right: 12,
    bottom: 12,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.liveBlue,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    ...shadows.soft,
  },
  jumpBusText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.onLiveBlue,
  },
  bottomArea: {
    gap: spacing.sm,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  gpsRow: {
    flex: 1,
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  awakePill: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceVariant,
  },
  awakePillActive: {
    backgroundColor: colors.sunriseStart,
    borderColor: colors.sunriseStart,
  },
  awakeText: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textPrimary,
  },
  awakeTextActive: {
    color: colors.onBrand,
  },
  endButton: {
    width: "100%",
    minHeight: buttonMetrics.height,
    borderRadius: buttonMetrics.radius,
    backgroundColor: colors.error,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    ...shadows.soft,
  },
  endButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  endButtonText: {
    ...typography.button,
    color: "#FFFFFF",
    textAlign: "center",
  },
  destHeader: {
    alignItems: "center",
    paddingTop: 50,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logoWrap: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: 6,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.sm,
    ...shadows.soft,
  },
  logo: {
    width: "100%",
    height: "100%",
    borderRadius: radius.sm,
  },
  destTitle: {
    ...typography.title,
    fontFamily: fonts.headingExtraBold,
    color: colors.onBrand,
    textAlign: "center",
  },
  destSheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    alignItems: "center",
    ...shadows.sheet,
  },
  destInner: {
    width: "100%",
    maxWidth: 420,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  destCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.success,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.lg,
    ...shadows.soft,
  },
  destSub: {
    fontSize: 18,
    lineHeight: 26,
    color: colors.textSecondary,
    textAlign: "center",
  },
  destStopName: {
    fontFamily: fonts.headingBold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.textPrimary,
    textAlign: "center",
    marginTop: 4,
    marginBottom: spacing.md,
  },
  countdownBox: {
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1.5,
    borderColor: colors.sunriseStart,
    borderRadius: radius.full,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginBottom: spacing.md,
  },
  countdownText: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.sunriseStart,
  },
  gpsRowDest: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.xl,
  },
});
