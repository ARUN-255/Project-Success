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
import { ApiError } from "@/api/client";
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
  const [showAutoEndedScreen, setShowAutoEndedScreen] = useState(false);
  const [homeCountdown, setHomeCountdown] = useState(5);
  const finishingRef = useRef(false);
  const navDoneRef = useRef(false);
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

  const goHomeOnce = useCallback(() => {
    if (navDoneRef.current) return;
    navDoneRef.current = true;
    router.replace("/routes");
  }, [router]);

  const handleFinishDestination = useCallback(async (fromAutoEnd = false) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    try {
      await endTrip(tripId);
    } catch (err) {
      const alreadyEnded = err instanceof ApiError && err.status === 409;
      if (!alreadyEnded) {
        finishingRef.current = false;
        setFinishing(false);
        const msg =
          err instanceof Error && err.message ? err.message : t("genericError");
        Alert.alert(t("endTrip"), msg, [
          { text: t("cancel"), style: "cancel" },
          {
            text: t("retry"),
            onPress: () => {
              void handleFinishDestination(fromAutoEnd);
            },
          },
        ]);
        return;
      }
    }
    await stopBackgroundTracking();
    setFinishing(false);
    if (fromAutoEnd) {
      setHomeCountdown(5);
      setShowAutoEndedScreen(true);
    } else {
      goHomeOnce();
    }
  }, [tripId, goHomeOnce, t]);

  useEffect(() => {
    if (!reachedFinal || showAutoEndedScreen) return;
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
  }, [reachedFinal, showAutoEndedScreen, destScale]);

  useEffect(() => {
    if (reachedFinal && autoEndSeconds === 0 && !showAutoEndedScreen) {
      void handleFinishDestination(true);
    }
  }, [reachedFinal, autoEndSeconds, showAutoEndedScreen, handleFinishDestination]);

  useEffect(() => {
    if (!showAutoEndedScreen) return;
    const timer = setInterval(() => {
      setHomeCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [showAutoEndedScreen]);

  useEffect(() => {
    if (showAutoEndedScreen && homeCountdown === 0) {
      goHomeOnce();
    }
  }, [showAutoEndedScreen, homeCountdown, goHomeOnce]);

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
              setHomeCountdown(5);
              setShowAutoEndedScreen(true);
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

  const nextStop = stops[nextStopIdx] ?? null;
  const prevStop = nextStopIdx > 0 ? stops[nextStopIdx - 1] : null;
  const afterNextStop = nextStopIdx + 1 < stops.length ? stops[nextStopIdx + 1] : null;
  const remainingAfter = Math.max(0, stops.length - (nextStopIdx + 2));

  const nextDistMeters =
    busCoords && nextStop
      ? distanceMeters(busCoords.lat, busCoords.lon, nextStop.latitude, nextStop.longitude)
      : null;

  const nextDistLabel =
    nextDistMeters === null
      ? "—"
      : nextDistMeters >= 1000
      ? `${(nextDistMeters / 1000).toFixed(1)} km`
      : `~${Math.round(nextDistMeters / 10) * 10} m`;

  const minutesToFinal = (() => {
    if (!busCoords || stops.length === 0 || nextStopIdx >= stops.length) return "—";
    const speed = Math.max(4.2, busCoords.avgSpeedMps || 8.33);
    let meters = distanceMeters(
      busCoords.lat,
      busCoords.lon,
      stops[nextStopIdx].latitude,
      stops[nextStopIdx].longitude
    );
    for (let i = nextStopIdx + 1; i < stops.length; i++) {
      meters += distanceMeters(
        stops[i - 1].latitude,
        stops[i - 1].longitude,
        stops[i].latitude,
        stops[i].longitude
      );
    }
    const mins = Math.max(1, Math.round(meters / speed / 60));
    return `${mins} min`;
  })();

  const elapsedMinLabel = `${Math.max(1, Math.floor(elapsedSec / 60))} min`;

  const handleReportProblem = () => {
    playTap();
    router.push("/report-bug");
  };

  if (reachedFinal) {
    const finalStopName = stops[stops.length - 1]?.stopName ?? params.name;
    return (
      <View style={stitch.screen}>
        <StatusBar style="dark" />
        <View style={stitch.topRow}>
          <View style={stitch.livePill}>
            <View style={stitch.liveDot} />
            <Text style={stitch.livePillText}>Trip live</Text>
          </View>
          <View style={[stitch.gpsPill, gpsOk ? stitch.gpsStrong : stitch.gpsWeak]}>
            <Ionicons
              name={gpsOk ? "locate-outline" : "warning-outline"}
              size={14}
              color={gpsOk ? "#15803D" : "#B45309"}
            />
            <Text style={[stitch.gpsPillText, { color: gpsOk ? "#15803D" : "#B45309" }]}>
              {gpsOk ? "GPS Strong" : "GPS Weak"}
            </Text>
          </View>
        </View>

        <View style={stitch.centerBody}>
          <View style={stitch.finalCard}>
            <View style={stitch.finalIconCircle}>
              <Ionicons name="flag-outline" size={30} color="#0F172A" />
            </View>
            <Text style={stitch.finalTitle}>{finalStopName}</Text>
            <Text style={stitch.finalSubtitle}>Last stop reached, end the trip?</Text>
            <Text style={{ fontSize: 14, fontWeight: "700", color: "#15803D" }}>
              Auto-ending in {Math.floor(autoEndSeconds / 60)}:{String(autoEndSeconds % 60).padStart(2, "0")}
            </Text>
            <View style={stitch.statsRow}>
              <View style={stitch.statTile}>
                <Text style={stitch.statValue}>{stops.length} / {stops.length}</Text>
                <Text style={stitch.statLabel}>Stops</Text>
              </View>
              <View style={stitch.statTile}>
                <Text style={stitch.statValue}>{elapsedMinLabel}</Text>
                <Text style={stitch.statLabel}>Duration</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={stitch.footer}>
          <Pressable onPress={handleReportProblem} style={stitch.reportBtn}>
            <Ionicons name="warning-outline" size={18} color="#EA580C" />
            <Text style={stitch.reportBtnText}>Report a problem</Text>
          </Pressable>
          <Pressable onPress={handleEndTrip} style={stitch.endBtn}>
            <View style={stitch.endBtnIcon}>
              <Ionicons name="chevron-forward" size={18} color="#E11D48" />
            </View>
            <Text style={stitch.endBtnText}>End trip</Text>
          </Pressable>
        </View>
      </View>
    );
  }


  if (showAutoEndedScreen) {
    return (
      <View style={{ flex: 1, backgroundColor: "#FFFFFF", justifyContent: "center", alignItems: "center", paddingHorizontal: 28 }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: "#16A34A", justifyContent: "center", alignItems: "center", marginBottom: 20 }}>
          <Ionicons name="checkmark" size={48} color="#FFFFFF" />
        </View>
        <Text style={{ fontSize: 24, fontWeight: "700", color: "#1A1446", textAlign: "center", marginBottom: 8 }}>
          Trip auto-ended
        </Text>
        <Text style={{ fontSize: 15, color: "#64748B", textAlign: "center", marginBottom: 28 }}>
          Route {params.busNumber} • Going to home in {homeCountdown}s
        </Text>
        <Pressable
          onPress={goHomeOnce}
          style={{ width: "100%", height: 52, borderRadius: 26, backgroundColor: "#FF6A00", justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "700" }}>
            Go to home
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={stitch.screen}>
      <StatusBar style="dark" />
      <View style={stitch.topRow}>
        <View style={stitch.livePill}>
          <View style={stitch.liveDot} />
          <Text style={stitch.livePillText}>Trip live</Text>
        </View>
        <View style={[stitch.gpsPill, gpsOk ? stitch.gpsStrong : stitch.gpsWeak]}>
          <Ionicons
            name={gpsOk ? "locate-outline" : "warning-outline"}
            size={14}
            color={gpsOk ? "#15803D" : "#B45309"}
          />
          <Text style={[stitch.gpsPillText, { color: gpsOk ? "#15803D" : "#B45309" }]}>
            {gpsOk ? "GPS Strong" : "GPS Weak"}
          </Text>
        </View>
      </View>

      {!gpsOk ? (
        <View style={stitch.warnBanner}>
          <Ionicons name="warning-outline" size={18} color="#92400E" />
          <Text style={stitch.warnBannerText}>Weak GPS, still trying</Text>
        </View>
      ) : null}

      <View style={stitch.mainBody}>
        <View style={stitch.nextCard}>
          <View style={stitch.nextBadge}>
            <Text style={stitch.nextBadgeText}>Next stop • Route {params.busNumber}</Text>
          </View>
          <Text style={stitch.nextStopName} numberOfLines={2}>
            {nextStop ? nextStop.stopName : params.name}
          </Text>
          <View style={stitch.statsRow}>
            <View style={stitch.statTile}>
              <Text style={[stitch.statValue, { color: "#1D4ED8" }]}>{nextDistLabel}</Text>
              <Text style={stitch.statLabel}>Distance</Text>
            </View>
            <View style={stitch.statTile}>
              <Text style={stitch.statValue}>{minutesToFinal}</Text>
              <Text style={stitch.statLabel}>To final stop</Text>
            </View>
          </View>
        </View>

        <View style={stitch.miniTimeline}>
          {prevStop ? (
            <View style={stitch.miniRow}>
              <View style={[stitch.miniDot, stitch.miniDotDone]} />
              <Text style={stitch.miniTextMuted} numberOfLines={1}>{prevStop.stopName}</Text>
            </View>
          ) : null}
          {nextStop ? (
            <View style={stitch.miniRow}>
              <View style={[stitch.miniDot, stitch.miniDotActive]} />
              <Text style={stitch.miniTextActive} numberOfLines={1}>
                {nextStop.stopName} (Next)
              </Text>
            </View>
          ) : null}
          {afterNextStop ? (
            <View style={stitch.miniRow}>
              <View style={[stitch.miniDot, stitch.miniDotNext]} />
              <Text style={stitch.miniTextMuted} numberOfLines={1}>
                {afterNextStop.stopName}
                {remainingAfter > 0 ? ` • +${remainingAfter} stops` : ""}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={stitch.footer}>
        <Pressable onPress={handleReportProblem} style={stitch.reportBtn}>
          <Ionicons name="warning-outline" size={18} color="#EA580C" />
          <Text style={stitch.reportBtnText}>Report a problem</Text>
        </Pressable>
        <Pressable onPress={handleEndTrip} style={stitch.endBtn}>
          <View style={stitch.endBtnIcon}>
            <Ionicons name="chevron-forward" size={18} color="#E11D48" />
          </View>
          <Text style={stitch.endBtnText}>End trip</Text>
        </Pressable>
      </View>
    </View>
  );
}

const stitch = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    justifyContent: "space-between",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 12,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  livePillText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },
  gpsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  gpsStrong: {
    backgroundColor: "#DCFCE7",
  },
  gpsWeak: {
    backgroundColor: "#FEF3C7",
  },
  gpsPillText: {
    fontWeight: "700",
    fontSize: 13,
  },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F59E0B",
    backgroundColor: "#FEF3C7",
  },
  warnBannerText: {
    color: "#92400E",
    fontWeight: "600",
    fontSize: 14,
  },
  mainBody: {
    flex: 1,
    justifyContent: "center",
    gap: 22,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  centerBody: {
    flex: 1,
    justifyContent: "center",
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  nextCard: {
    borderWidth: 1.5,
    borderColor: "#6366F1",
    backgroundColor: "#FFF7F2",
    borderRadius: 24,
    padding: 20,
    alignItems: "center",
    gap: 14,
  },
  nextBadge: {
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  nextBadgeText: {
    color: "#1E1B4B",
    fontSize: 13,
    fontWeight: "700",
  },
  nextStopName: {
    fontSize: 28,
    fontWeight: "800",
    color: "#1E1B4B",
    textAlign: "center",
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  statTile: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  statValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E1B4B",
  },
  statLabel: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  miniTimeline: {
    paddingHorizontal: 8,
    gap: 12,
  },
  miniRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  miniDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  miniDotDone: {
    backgroundColor: "#475569",
  },
  miniDotActive: {
    backgroundColor: "#2563EB",
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  miniDotNext: {
    borderWidth: 2,
    borderColor: "#94A3B8",
    backgroundColor: "#FFFFFF",
  },
  miniTextMuted: {
    fontSize: 14,
    color: "#475569",
    flex: 1,
  },
  miniTextActive: {
    fontSize: 14,
    fontWeight: "700",
    color: "#2563EB",
    flex: 1,
  },
  finalCard: {
    borderWidth: 1.5,
    borderColor: "#22C55E",
    backgroundColor: "#DCFCE7",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  finalIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
  },
  finalTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#14532D",
    textAlign: "center",
  },
  finalSubtitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#166534",
    textAlign: "center",
  },
  footer: {
    gap: 12,
    maxWidth: 460,
    width: "100%",
    alignSelf: "center",
  },
  reportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  reportBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E1B4B",
  },
  endBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 54,
    borderRadius: 999,
    backgroundColor: "#E11D48",
    paddingHorizontal: 8,
  },
  endBtnIcon: {
    position: "absolute",
    left: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  endBtnText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
