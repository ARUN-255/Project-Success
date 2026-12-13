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
import { useLanguage } from "@/i18n";
import { buttonMetrics, colors, radius, spacing, typography } from "@/theme";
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
  const { t } = useLanguage();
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
      setAutoEndSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(countdown);
          handleFinishDestination();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdown);
  }, [reachedFinal, destScale, handleFinishDestination]);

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
      <View style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.destHeader}>
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.destTitle}>{t("reachedDestinationTitle")}</Text>
        </View>

        <View style={styles.destSheet}>
          <View style={styles.destInner}>
            <Animated.View
              style={[styles.destCircle, { transform: [{ scale: destScale }] }]}
            >
              <Ionicons name="checkmark" size={90} color="#FFFFFF" />
            </Animated.View>
            <Text style={styles.destSub}>{t("youHaveReached")}</Text>
            <Text style={styles.destStopName}>{finalStopName}</Text>

            <View style={styles.countdownBox}>
              <Text style={styles.countdownText}>
                {t("autoEndingIn")} {countdownFormatted}
              </Text>
            </View>

            <View style={styles.gpsRowDest}>
              <View style={[styles.gpsDot, gpsOk ? styles.gpsDotOk : styles.gpsDotWarn]} />
              <Text style={styles.gpsText}>
                {gpsOk ? t("sharingLocation") : t("retryingLocation")}
              </Text>
            </View>

            <Pressable
              onPress={() => {
                playTap();
                handleFinishDestination();
              }}
              disabled={finishing}
              style={({ pressed }) => [
                styles.endButton,
                pressed && !finishing && styles.endButtonPressed,
              ]}
            >
              {finishing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.endButtonText}>{t("endTrip")}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <Text style={styles.routeTitle} numberOfLines={2}>
            {params.name}
          </Text>
          <View style={styles.liveBadge}>
            <Animated.View style={[styles.liveDot, { opacity: livePulse }]} />
            <Text style={styles.liveText}>{t("liveBadge")}</Text>
          </View>
        </View>

        <View style={styles.headerMetaRow}>
          <Text style={styles.headerMeta}>
            {t("busNoLabel")} : {params.busNumber} •{" "}
            {isEvening ? t("eveningTrip") : t("morningTrip")} • {elapsedFormatted}
          </Text>
          {waitingCount > 0 ? (
            <View style={styles.waitingPill}>
              <Text style={styles.waitingText}>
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
              <Text style={[styles.colHeader, styles.timeCol]}>
                {t("colTime")}
              </Text>
              <Text style={[styles.colHeader, styles.stopCol]}>
                {t("colStops")}
              </Text>
              <Text style={[styles.colHeader, styles.statusCol]}>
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
                        <Text style={styles.timeText}>{schedStr}</Text>
                        {!isPassed && etaStr ? (
                          <Text style={styles.etaText}>{etaStr}</Text>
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
                          <Text style={styles.distBadge}>
                            {formatDistance(distToThis)} {t("awayLabel")}
                          </Text>
                        ) : null}
                      </View>

                      <Text
                        style={[
                          styles.statusText,
                          isPassed && styles.statusPassed,
                          isNext && styles.statusCurrent,
                        ]}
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
                <Text style={styles.jumpBusText}>{t("jumpToBus")}</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.bottomArea}>
            <View style={styles.statusRow}>
              <View style={styles.gpsRow}>
                <View
                  style={[
                    styles.gpsDot,
                    gpsOk ? styles.gpsDotOk : styles.gpsDotWarn,
                  ]}
                />
                <Text style={styles.gpsText}>
                  {gpsOk ? t("sharingLocation") : t("retryingLocation")}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  playTap();
                  setKeepAwake((v) => !v);
                }}
                style={[
                  styles.awakePill,
                  keepAwake && styles.awakePillActive,
                ]}
              >
                <Ionicons
                  name={keepAwake ? "sunny" : "sunny-outline"}
                  size={15}
                  color={keepAwake ? colors.onBrand : colors.textPrimary}
                />
                <Text
                  style={[
                    styles.awakeText,
                    keepAwake && styles.awakeTextActive,
                  ]}
                >
                  {t("keepScreenOn")}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleEndTrip}
              style={({ pressed }) => [
                styles.endButton,
                pressed && styles.endButtonPressed,
              ]}
            >
              <Text style={styles.endButtonText}>{t("endTrip")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.brand,
  },
  header: {
    paddingTop: 46,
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
    fontSize: 19,
    fontWeight: "700",
    lineHeight: 24,
    color: colors.onBrand,
    flex: 1,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.success,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 5,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  liveText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerMetaRow: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    gap: 8,
  },
  headerMeta: {
    fontSize: 14,
    fontWeight: "600",
    color: "#DBEAFE",
    flex: 1,
  },
  waitingPill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  waitingText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.brand,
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
    borderColor: colors.inputBorder,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    elevation: 2,
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.textPrimary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
  },
  colHeader: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  timeCol: {
    width: 60,
  },
  stopCol: {
    flex: 1,
    paddingLeft: 32,
  },
  statusCol: {
    width: 54,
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
    borderBottomColor: colors.border,
  },
  stopRowActive: {
    backgroundColor: colors.activeRow,
  },
  timeColBox: {
    width: 60,
    justifyContent: "center",
  },
  timeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  etaText: {
    fontSize: 11,
    fontWeight: "700",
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
    backgroundColor: colors.border,
  },
  trackLineBottom: {
    flex: 1,
    width: 4,
    backgroundColor: colors.border,
  },
  trackLinePassed: {
    backgroundColor: colors.brand,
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
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2,
  },
  stopDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  stopDotPassed: {
    borderColor: colors.brand,
    backgroundColor: colors.brand,
  },
  stopDotNext: {
    borderColor: colors.brand,
    backgroundColor: "#DBEAFE",
  },
  busCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    justifyContent: "center",
    alignItems: "center",
  },
  stopTextCol: {
    flex: 1,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  stopName: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  distBadge: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.brand,
    marginTop: 2,
  },
  statusText: {
    width: 54,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
  },
  statusPassed: {
    color: colors.success,
  },
  statusCurrent: {
    color: colors.brand,
  },
  jumpBusBtn: {
    position: "absolute",
    right: 12,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brand,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    elevation: 4,
  },
  jumpBusText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.onBrand,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  gpsDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  gpsDotOk: {
    backgroundColor: colors.success,
  },
  gpsDotWarn: {
    backgroundColor: colors.warning,
  },
  gpsText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  awakePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.background,
  },
  awakePillActive: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  awakeText: {
    fontSize: 12,
    fontWeight: "700",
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
  },
  endButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  endButtonText: {
    ...typography.button,
    color: "#FFFFFF",
  },
  destHeader: {
    alignItems: "center",
    paddingTop: 48,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  destTitle: {
    ...typography.title,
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
  },
  destSub: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },
  destStopName: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
    marginTop: 4,
    marginBottom: spacing.md,
  },
  countdownBox: {
    backgroundColor: colors.activeRow,
    borderWidth: 1,
    borderColor: colors.brand,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: spacing.md,
  },
  countdownText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.brand,
  },
  gpsRowDest: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.xl,
  },
});