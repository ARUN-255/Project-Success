import type { CameraRef } from "@maplibre/maplibre-react-native";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { ApiError } from "@/api/client";
import {
  formatTime12h,
  getLiveLocationByRoute,
  haversineDistanceMeters,
  type LiveLocationResponse,
} from "@/api/location";
import {
  getBuses,
  getMyRoutePref,
  getRoutePath,
  getRouteStops,
  getRoutes,
  type RouteItem,
  type RouteStop,
  type TripType,
} from "@/api/routes";
import { sendStudentPing } from "@/api/me";
import { createBusRequest, getBusRequestCount } from "@/api/requests";
import { clearSession, getStudent } from "@/api/session";
import { AdBanner } from "@/components/AdBanner";
import { getShareLocationPref } from "@/utils/settings";
import { LiveTrackingMap } from "@/components/LiveTrackingMap";
import { TrackingBottomSheet } from "@/components/TrackingBottomSheet";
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
import {
  computeBearingDeg,
  computeBounds,
  computeEtaDetails,
  computeMaxAdvanceMeters,
  computeMedianSpeedKmh,
  cumulativeDistancesMeters,
  decodePolyline,
  interpolateWithBearing,
  snapToPath,
  type LatLng,
} from "@/utils/polyline";

const BASE_POLL_MS = 5000;
const BACKOFF_STEPS_MS = [5000, 10000, 20000];

export default function TrackScreen() {
  const router = useRouter();
  const { lang, t } = useLanguage();
  const bodyFont = lang === "ta" ? fonts.bodyTa : fonts.bodyEn;

  const params = useLocalSearchParams<{
    routeId?: string;
    trip?: string;
    stopId?: string;
  }>();
  const requestedRouteId = useMemo(() => {
    const n = Number(params.routeId);
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [params.routeId]);
  const tripType: TripType = useMemo(() => {
    if (params.trip === "MORNING" || params.trip === "EVENING") {
      return params.trip;
    }
    return new Date().getHours() < 12 ? "MORNING" : "EVENING";
  }, [params.trip]);

  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<
    "network" | "expired" | "generic" | null
  >(null);

  const [route, setRoute] = useState<RouteItem | null>(null);
  const [busNumber, setBusNumber] = useState("");
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [studentStopId, setStudentStopId] = useState<number | null>(null);
  const [missingEveningPref, setMissingEveningPref] = useState(false);

  const [pathPoints, setPathPoints] = useState<LatLng[]>([]);
  const [cumDists, setCumDists] = useState<number[]>([]);
  const [stopDistMap, setStopDistMap] = useState<Record<number, number>>({});

  const [live, setLive] = useState<LiveLocationResponse | null>(null);
  const [tripEnded, setTripEnded] = useState(false);
  const [busProgressM, setBusProgressM] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [renderedBusPos, setRenderedBusPos] = useState<LatLng | null>(null);
  const [busBearingDeg, setBusBearingDeg] = useState(0);
  const [recentSpeeds, setRecentSpeeds] = useState<number[]>([]);

  const [followBus, setFollowBus] = useState(true);
  const [shareLocEnabled, setShareLocEnabled] = useState(false);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestModal, setRequestModal] = useState<{
    kind: "sent" | "already";
    count: number;
  } | null>(null);
  const [isFocused, setIsFocused] = useState(true);
  const [appState, setAppState] = useState(AppState.currentState);

  const cameraRef = useRef<CameraRef>(null);
  const lastProgressRef = useRef(0);
  const hasPriorProgressRef = useRef(false);
  const lastSnapTimeMsRef = useRef<number | null>(null);
  const renderedProgressRef = useRef(0);
  const busPosRef = useRef<LatLng | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const backoffIdxRef = useRef(0);
  const wasLiveRef = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener("change", setAppState);
    return () => sub.remove();
  }, []);

  const animateAlongPath = useCallback(
    (points: LatLng[], cum: number[], targetProgressM: number) => {
      if (animFrameRef.current != null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      const startProg = renderedProgressRef.current;
      if (!busPosRef.current || Math.abs(targetProgressM - startProg) > 1500) {
        renderedProgressRef.current = targetProgressM;
        const { point, bearingDeg } = interpolateWithBearing(points, cum, targetProgressM);
        busPosRef.current = point;
        setRenderedBusPos(point);
        setBusBearingDeg(bearingDeg);
        setBusProgressM(targetProgressM);
        return;
      }
      const startTime = Date.now();
      const duration = 5200;
      let lastEmit = 0;
      let lastTick = 0;

      const step = () => {
        const now = Date.now();
        const tNorm = Math.min(1, (now - startTime) / duration);
        if (tNorm < 1 && now - lastEmit < 40) {
          animFrameRef.current = requestAnimationFrame(step);
          return;
        }
        lastEmit = now;
        const curProg = startProg + (targetProgressM - startProg) * tNorm;
        renderedProgressRef.current = curProg;
        if (now - lastTick >= 33 || tNorm >= 1) {
          lastTick = now;
          const { point, bearingDeg } = interpolateWithBearing(points, cum, curProg);
          busPosRef.current = point;
          setRenderedBusPos(point);
          setBusBearingDeg(bearingDeg);
          setBusProgressM(curProg);
        }
        if (tNorm < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    []
  );

  const animateBusTo = useCallback((target: LatLng) => {
    if (animFrameRef.current != null) {
      cancelAnimationFrame(animFrameRef.current);
    }
    const start = busPosRef.current;
    if (!start) {
      busPosRef.current = target;
      setRenderedBusPos(target);
      return;
    }
    const startTime = Date.now();
    const duration = 5200;
    const bearing = computeBearingDeg(start, target);
    setBusBearingDeg(bearing);

    const step = () => {
      const tNorm = Math.min(1, (Date.now() - startTime) / duration);
      const next: LatLng = {
        lat: start.lat + (target.lat - start.lat) * tNorm,
        lon: start.lon + (target.lon - start.lon) * tNorm,
      };
      busPosRef.current = next;
      setRenderedBusPos(next);
      if (tNorm < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      }
    };
    animFrameRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      if (animFrameRef.current != null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const loadRouteBundle = useCallback(async () => {
    setLoading(true);
    setFatalError(null);

    try {
      const prefs = await getMyRoutePref();
      const morningPref = prefs.find((p) => p.tripType === "MORNING");
      const activePref = prefs.find((p) => p.tripType === tripType);
      const routeId = requestedRouteId ?? activePref?.routeId ?? morningPref?.routeId;

      if (!routeId) {
        router.replace("/route");
        return;
      }

      if (tripType === "EVENING" && !activePref) {
        setMissingEveningPref(true);
        setStudentStopId(null);
      } else {
        setMissingEveningPref(false);
        setStudentStopId(activePref?.stopId ?? null);
      }

      const [routesList, busesList, stopsList] = await Promise.all([
        getRoutes(),
        getBuses(),
        getRouteStops(routeId, tripType),
      ]);

      const foundRoute = routesList.find((r) => r.id === routeId) ?? null;
      if (!foundRoute) {
        router.replace(requestedRouteId ? "/home" : "/route");
        return;
      }
      setRoute(foundRoute);

      const foundBus = busesList.find((b) => b.id === foundRoute.busId);
      setBusNumber(foundBus?.busNumber ?? "");

      const sortedStops = [...stopsList].sort(
        (a, b) => a.sequenceOrder - b.sequenceOrder
      );
      setStops(sortedStops);

      let decoded: LatLng[] = [];
      let distMap: Record<number, number> = {};

      try {
        const pathRes = await getRoutePath(routeId, tripType);
        decoded = decodePolyline(pathRes.polyline);
        for (const s of pathRes.stops) {
          if (s.distanceAlongM != null) {
            distMap[s.stopId] = s.distanceAlongM;
          }
        }
      } catch (pathErr) {
        if (pathErr instanceof ApiError && pathErr.status === 404) {
          decoded = sortedStops.map((s) => ({
            lat: s.latitude,
            lon: s.longitude,
          }));
        } else {
          throw pathErr;
        }
      }

      if (decoded.length < 2 && sortedStops.length >= 2) {
        decoded = sortedStops.map((s) => ({
          lat: s.latitude,
          lon: s.longitude,
        }));
      }

      const cum = cumulativeDistancesMeters(decoded);
      if (cum.length > 0) {
        sortedStops.forEach((s) => {
          if (distMap[s.stopId] == null || !Number.isFinite(distMap[s.stopId])) {
            const res = snapToPath(decoded, cum, s.latitude, s.longitude, 0, 0, 100000);
            if (Number.isFinite(res.progressM)) {
              distMap[s.stopId] = Math.round(res.progressM);
            }
          }
        });
      }

      setPathPoints(decoded);
      setCumDists(cum);
      setStopDistMap(distMap);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        setFatalError("expired");
      } else if (err instanceof ApiError && err.status === 0) {
        setFatalError("network");
      } else {
        setFatalError("generic");
      }
    } finally {
      setLoading(false);
    }
  }, [requestedRouteId, router, tripType]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      Promise.all([getStudent(), getShareLocationPref()]).then(
        ([sess, localShare]) => {
          setShareLocEnabled(sess?.shareLocationAllowed ?? localShare);
        }
      );
      loadRouteBundle();
      return () => {
        setIsFocused(false);
      };
    }, [loadRouteBundle])
  );

  useEffect(() => {
    if (!isFocused || appState !== "active" || !route || fatalError) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res = await getLiveLocationByRoute(route.id);
        if (cancelled) return;
        backoffIdxRef.current = 0;

        if (!res) {
          setLive(null);
          if (wasLiveRef.current) {
            setTripEnded(true);
          }
        } else {
          setLive(res);
          wasLiveRef.current = true;
          setTripEnded(false);

          setRecentSpeeds((prev) => [...prev.slice(-9), res.speedKmh]);

          if (pathPoints.length >= 2 && cumDists.length >= 2) {
            const nowMs = Date.now();
            const priorProg = hasPriorProgressRef.current ? lastProgressRef.current : null;
            const elapsedSec =
              lastSnapTimeMsRef.current != null
                ? Math.max(1, (nowMs - lastSnapTimeMsRef.current) / 1000)
                : 5;
            const maxAdv =
              priorProg != null ? computeMaxAdvanceMeters(res.speedKmh, elapsedSec) : undefined;
            const snap = snapToPath(
              pathPoints,
              cumDists,
              res.lat,
              res.lon,
              priorProg,
              50,
              80,
              maxAdv
            );
            setOffRoute(snap.offRoute);
            if (snap.offRoute) {
              if (!hasPriorProgressRef.current) {
                setBusProgressM(snap.progressM);
              }
              animateBusTo(snap.snapped);
            } else {
              hasPriorProgressRef.current = true;
              lastProgressRef.current = snap.progressM;
              lastSnapTimeMsRef.current = nowMs;
              animateAlongPath(pathPoints, cumDists, snap.progressM);
            }


          } else {
            animateBusTo({ lat: res.lat, lon: res.lon });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await clearSession();
          setFatalError("expired");
          return;
        }
        backoffIdxRef.current = Math.min(
          backoffIdxRef.current + 1,
          BACKOFF_STEPS_MS.length - 1
        );
      }

      if (!cancelled) {
        const delay = BACKOFF_STEPS_MS[backoffIdxRef.current] ?? BASE_POLL_MS;
        timer = setTimeout(poll, delay);
      }
    };

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isFocused, appState, route, fatalError, pathPoints, cumDists, animateBusTo, animateAlongPath]);

  const studentStop = useMemo(
    () => stops.find((s) => s.stopId === studentStopId) ?? null,
    [stops, studentStopId]
  );

  const { nearStop, nextStop } = useMemo(() => {
    if (stops.length === 0) return { nearStop: null, nextStop: null };
    let near: RouteStop | null = null;
    for (const s of stops) {
      const d = stopDistMap[s.stopId];
      if (d != null && Math.abs(d - busProgressM) <= 150) {
        near = s;
        break;
      }
    }
    const next =
      stops.find((s) => (stopDistMap[s.stopId] ?? 0) > busProgressM + 30) ??
      stops[stops.length - 1];
    return { nearStop: near, nextStop: next };
  }, [stops, stopDistMap, busProgressM]);

  const studentStopDistM =
    studentStop != null ? stopDistMap[studentStop.stopId] ?? null : null;

  const totalPathM = cumDists[cumDists.length - 1] ?? 0;
  const reachedDestination =
    live != null && !tripEnded && totalPathM > 0 && busProgressM >= totalPathM - 50;

  useEffect(() => {
    if (
      !shareLocEnabled ||
      !isFocused ||
      appState !== "active" ||
      !route ||
      !live ||
      tripEnded ||
      reachedDestination
    ) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const pingOnce = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted" || cancelled) return;
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        await sendStudentPing({
          routeId: route.id,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          speedMps: pos.coords.speed,
          accuracy: pos.coords.accuracy,
          clientTimeMs: pos.timestamp,
        });
      } catch {
        // Quietly ignore student ping errors
      }
    };

    pingOnce();
    timer = setInterval(pingOnce, 10000);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [
    shareLocEnabled,
    isFocused,
    appState,
    route,
    live,
    tripEnded,
    reachedDestination,
  ]);

  const handleBusNotRunning = async () => {
    if (!route || requestLoading) return;
    setRequestLoading(true);
    setRequestError(null);
    try {
      const res = await createBusRequest(route.id, tripType);
      setRequestModal({ kind: "sent", count: res.routeRequestCount });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const msg = err.message.toLowerCase();
        if (msg.includes("already requested")) {
          const countRes = await getBusRequestCount(route.id, tripType).catch(
            () => ({ count: 1 })
          );
          setRequestModal({ kind: "already", count: countRes.count });
        } else if (msg.includes("window")) {
          setRequestError(t("reqOutsideWindow"));
        } else if (msg.includes("already running")) {
          setRequestError(t("reqAlreadyRunning"));
        } else {
          setRequestError(t("trackErrorSub"));
        }
      } else if (err instanceof ApiError && err.status === 400) {
        setRequestError(t("reqNoPref"));
      } else if (err instanceof ApiError && err.status === 0) {
        setRequestError(t("trackNoInternetSub"));
      } else {
        setRequestError(t("trackErrorSub"));
      }
    } finally {
      setRequestLoading(false);
    }
  };

  const passedStudentStop =
    live != null &&
    studentStopDistM != null &&
    busProgressM > studentStopDistM + 60;


  const remainingMeters =
    live != null && studentStopDistM != null
      ? Math.max(0, studentStopDistM - busProgressM)
      : null;

  const medianSpeedKmh = useMemo(
    () => computeMedianSpeedKmh(recentSpeeds),
    [recentSpeeds]
  );

  const passedMinsAgo = useMemo(() => {
    if (!passedStudentStop || studentStopDistM == null || !live) return null;
    const pastMeters = Math.max(0, busProgressM - studentStopDistM);
    const speed = medianSpeedKmh > 3 ? medianSpeedKmh : live.speedKmh ?? 0;
    if (!Number.isFinite(pastMeters) || !Number.isFinite(speed) || speed < 3) return null;
    return Math.max(1, Math.round(((pastMeters / 1000) / speed) * 60));
  }, [passedStudentStop, studentStopDistM, busProgressM, medianSpeedKmh, live]);

  const etaDetails = useMemo(() => {
    if (!live || live.stale || passedStudentStop || remainingMeters == null || !studentStop) {
      return null;
    }
    const sched =
      tripType === "EVENING" ? studentStop.eveningTime : studentStop.morningTime;
    return computeEtaDetails(remainingMeters, medianSpeedKmh, sched);
  }, [live, passedStudentStop, remainingMeters, studentStop, medianSpeedKmh, tripType]);

  const stopEtas = useMemo(() => {
    const map: Record<number, ReturnType<typeof computeEtaDetails>> = {};
    if (!live || live.stale || tripEnded || stops.length === 0) return map;
    for (const s of stops) {
      const dist = stopDistMap[s.stopId];
      if (dist == null || dist < busProgressM - 30) continue;
      const sched = tripType === "EVENING" ? s.eveningTime : s.morningTime;
      map[s.stopId] = computeEtaDetails(
        Math.max(0, dist - busProgressM),
        medianSpeedKmh,
        sched
      );
    }
    return map;
  }, [live, tripEnded, stops, stopDistMap, busProgressM, medianSpeedKmh, tripType]);

  const finalStopEta = useMemo(() => {
    if (!live || live.stale || tripEnded || stops.length === 0) return null;
    const last = stops[stops.length - 1];
    const eta = stopEtas[last.stopId];
    if (!eta) return null;
    return {
      stopName: last.stopName,
      arrivalTimeLabel: eta.arrivalTimeLabel,
      statusKind: eta.statusKind,
      lateMinutes: eta.lateMinutes,
    };
  }, [live, tripEnded, stops, stopEtas]);

  const directDistLabel = useMemo(() => {
    if (!live || !studentStop) return null;
    const meters =
      remainingMeters != null
        ? remainingMeters
        : haversineDistanceMeters(
            live.lat,
            live.lon,
            studentStop.latitude,
            studentStop.longitude
          );
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)}${t("kmAwaySuffix")}`;
    }
    return `${Math.round(meters)}${t("mAwaySuffix")}`;
  }, [live, studentStop, remainingMeters, t]);

  const firstStopTime = useMemo(() => {
    if (stops.length === 0) return "";
    const first = stops[0];
    return formatTime12h(
      tripType === "EVENING" ? first.eveningTime : first.morningTime
    );
  }, [stops, tripType]);

  const handleRecenter = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFollowBus(true);
    if (renderedBusPos) {
      cameraRef.current?.easeTo({
        center: [renderedBusPos.lon, renderedBusPos.lat],
        zoom: 16.8,
        bearing: busBearingDeg,
        pitch: 45,
        padding: { top: 80, right: 0, bottom: 320, left: 0 },
        duration: 500,
      });
    } else {
      const bounds = computeBounds(pathPoints);
      if (bounds) {
        cameraRef.current?.fitBounds(
          [bounds.sw[0], bounds.sw[1], bounds.ne[0], bounds.ne[1]],
          { padding: { top: 110, right: 44, bottom: 50, left: 44 }, duration: 500 }
        );
      }
    }
  };

  const handleMyStop = () => {
    if (!studentStop) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFollowBus(false);
    cameraRef.current?.easeTo({
      center: [studentStop.longitude, studentStop.latitude],
      zoom: 16.5,
      padding: { top: 90, right: 0, bottom: 260, left: 0 },
      duration: 500,
    });
  };

  const topChip = (() => {
    if (tripEnded) {
      return { label: t("trackTripEndedChip"), bg: "#E8F9EF", dot: "#14B85A", text: "#14B85A" };
    }
    if (!live) {
      return { label: t("trackScheduledChip"), bg: "#F4F2FA", dot: colors.electricBlue, text: colors.electricBlue };
    }
    if (live.stale) {
      return { label: t("trackStaleChip"), bg: "#FEF3C7", dot: "#D97706", text: "#B45309" };
    }
    if (offRoute) {
      return { label: t("trackOffRouteChip"), bg: "#FEF3C7", dot: "#F59E0B", text: "#B45309" };
    }
    return { label: t("trackLiveChip"), bg: "#E8F9EF", dot: "#14B85A", text: "#14B85A" };
  })();

  const topSecondLine = (() => {
    if (tripEnded) return t("trackTripEndedSub");
    if (!live) {
      return firstStopTime ? `${t("trackScheduledStartPrefix")}${firstStopTime}` : "";
    }
    if (reachedDestination && stops.length > 0) return `${t("trackReachedDestPrefix")}${stops[stops.length - 1].stopName}`;
    if (nearStop) return `${t("trackNearPrefix")}${nearStop.stopName}`;
    if (nextStop) return `${t("trackNextPrefix")}${nextStop.stopName}`;
    return "";
  })();

  if (loading) {
    return (
      <View style={styles.centerScreen}>
        <ActivityIndicator size="large" color={colors.deepOrange} />
      </View>
    );
  }

  if (fatalError) {
    const isExpired = fatalError === "expired";
    const isNet = fatalError === "network";
    return (
      <SafeAreaView style={styles.errorScreen}>
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>
            {isExpired
              ? t("trackSessionExpiredTitle")
              : isNet
              ? t("trackNoInternetTitle")
              : t("trackErrorTitle")}
          </Text>
          <Text style={[styles.errorSub, { fontFamily: bodyFont }]}>
            {isExpired
              ? t("trackSessionExpiredSub")
              : isNet
              ? t("trackNoInternetSub")
              : t("trackErrorSub")}
          </Text>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (isExpired) {
                router.replace("/college");
              } else {
                loadRouteBundle();
              }
            }}
            accessibilityRole="button"
            style={styles.ctaShadow}
          >
            <LinearGradient
              colors={gradients.button.colors}
              start={gradients.button.start}
              end={gradients.button.end}
              style={styles.ctaBtn}
            >
              <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                {isExpired
                  ? t("trackSignInAgainBtn")
                  : isNet
                  ? t("retryBtn")
                  : t("tryAgainBtn")}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.screen}>
      <View style={styles.mapWrap}>
        <LiveTrackingMap
          pathPoints={pathPoints}
          cumDists={cumDists}
          stops={stops}
          studentStop={studentStop}
          live={live}
          tripEnded={tripEnded}
          busProgressM={busProgressM}
          renderedBusPos={renderedBusPos}
          busBearingDeg={busBearingDeg}
          followBus={followBus}
          onUserPan={() => setFollowBus(false)}
          yourStopLabel={t("trackYourStopPin")}
          bodyFont={bodyFont}
          cameraRef={cameraRef}
        />

        <SafeAreaView edges={["top"]} style={styles.topOverlay} pointerEvents="box-none">
          <View style={styles.topBar}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("goBackA11y")}
              style={styles.backBtn}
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

            <View style={[styles.statusChip, { backgroundColor: topChip.bg }]}>
              <View style={[styles.chipDot, { backgroundColor: topChip.dot }]} />
              <Text style={[styles.statusChipText, { color: topChip.text, fontFamily: bodyFont }]}>
                {topChip.label}
              </Text>
            </View>
          </View>

          {missingEveningPref && route ? (
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({
                  pathname: "/stop",
                  params: {
                    routeId: String(route.id),
                    routeName: route.name,
                    busNumber,
                    trip: "EVENING",
                  },
                });
              }}
              style={styles.eveningBanner}
            >
              <Text style={[styles.eveningBannerText, { fontFamily: bodyFont }]}>
                {t("trackChooseEveningBanner")}
              </Text>
            </Pressable>
          ) : null}

          {requestError ? (
            <View style={styles.reqErrorBanner}>
              <Text style={[styles.reqErrorText, { fontFamily: bodyFont }]}>
                {requestError}
              </Text>
            </View>
          ) : null}

          {live && !tripEnded && live.accuracy > 100 ? (
            <View style={styles.weakGpsBanner}>
              <Text style={[styles.weakGpsText, { fontFamily: bodyFont }]}>
                {t("trackWeakGpsBanner")}
              </Text>
            </View>
          ) : null}
        </SafeAreaView>

      </View>

      <TrackingBottomSheet
        tripType={tripType}
        tripEnded={tripEnded}
        live={live}
        firstStopTime={firstStopTime}
        studentStop={studentStop}
        studentStopId={studentStopId}
        passedStudentStop={passedStudentStop}
        passedMinsAgo={passedMinsAgo}
        reachedDestination={reachedDestination}
        etaDetails={etaDetails}
        stopEtas={stopEtas}
        finalStopEta={finalStopEta}
        directDistLabel={directDistLabel}
        nextStop={nextStop}
        stops={stops}
        followBus={followBus}
        showMyStop={Boolean(studentStop && !passedStudentStop && !tripEnded)}
        onRecenter={handleRecenter}
        onMyStop={handleMyStop}
        onBusNotRunning={!live && !tripEnded ? handleBusNotRunning : undefined}
        requestLoading={requestLoading}
      />

      <Modal
        visible={requestModal !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.reqBackdrop}>
          <View style={styles.reqSheet}>
            <View style={styles.reqHandle} />
            <View
              style={[
                styles.reqBadge,
                requestModal?.kind === "already"
                  ? styles.reqBadgeBlue
                  : styles.reqBadgeOrange,
              ]}
            >
              <Svg width={36} height={36} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M5 13l4 4L19 7"
                  stroke={colors.white}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <Text style={styles.reqTitle}>
              {requestModal?.kind === "already"
                ? t("reqAlreadyTitle")
                : t("reqSentTitle")}
            </Text>
            <Text style={[styles.reqSub, { fontFamily: bodyFont }]}>
              {requestModal?.kind === "already"
                ? `${t("reqAlreadyPrefix")}${requestModal.count}${
                    requestModal.count === 1
                      ? t("reqAlreadyOneSuffix")
                      : t("reqAlreadySuffix")
                  }`
                : `${requestModal?.count ?? 1}${
                    (requestModal?.count ?? 1) === 1
                      ? t("reqCountOneSuffix")
                      : t("reqCountSuffix")
                  }`}
            </Text>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setRequestModal(null);
              }}
              style={styles.ctaShadow}
            >
              <LinearGradient
                colors={gradients.button.colors}
                start={gradients.button.start}
                end={gradients.button.end}
                style={styles.ctaBtn}
              >
                <Text style={[styles.ctaText, { fontFamily: bodyFont }]}>
                  {t("reqDoneBtn")}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#EFEFF7" },
  centerScreen: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
  errorScreen: {
    flex: 1,
    backgroundColor: "#F4F2FA",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.pageMargin,
  },
  errorCard: {
    width: "100%",
    padding: spacing.lg,
    borderRadius: radii.sheet,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 12,
    ...shadows.soft,
  },
  errorTitle: { ...typography.cardTitle, color: colors.deepNavy },
  errorSub: { ...typography.bodyMd, color: colors.textSecondary },
  ctaShadow: { borderRadius: radii.pill, ...shadows.orangeGlow },
  ctaBtn: { height: 54, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  ctaText: { ...typography.buttonLabel, color: colors.white },
  mapWrap: { flex: 1, position: "relative" },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: 8,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.soft,
  },
  topTextCol: { flex: 1, gap: 1 },
  topRouteTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.deepNavy,
  },
  topSecondLine: { fontSize: 13, lineHeight: 17, color: colors.textSecondary },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  statusChipText: { fontSize: 13, fontWeight: "700" },
  eveningBanner: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.deepOrange,
    ...shadows.orangeGlow,
  },
  eveningBannerText: { fontSize: 14, fontWeight: "700", color: colors.white },
  weakGpsBanner: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: "#FFF7E6",
    borderWidth: 1,
    borderColor: "#FFD166",
    ...shadows.soft,
  },
  weakGpsText: { fontSize: 14, fontWeight: "700", color: colors.deepNavy },
  mapControls: { alignSelf: "flex-end", marginTop: 4, gap: 8, alignItems: "flex-end" },
  controlPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  controlText: { fontSize: 14, fontWeight: "700", color: colors.deepNavy },
  reqErrorBanner: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    ...shadows.soft,
  },
  reqErrorText: { fontSize: 14, fontWeight: "700", color: colors.error, textAlign: "center" },
  reqBackdrop: {
    flex: 1,
    backgroundColor: "rgba(27, 20, 80, 0.50)",
    justifyContent: "flex-end",
  },
  reqSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.lg,
    paddingTop: 14,
    paddingBottom: spacing.xl,
    alignItems: "center",
    gap: 12,
    ...shadows.sheet,
  },
  reqHandle: {
    width: 44,
    height: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.borderLight,
    marginBottom: 8,
  },
  reqBadge: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  reqBadgeOrange: { backgroundColor: colors.deepOrange },
  reqBadgeBlue: { backgroundColor: colors.electricBlue },
  reqTitle: {
    ...typography.badgeTitle,
    color: colors.deepNavy,
    textAlign: "center",
  },
  reqSub: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: 8,
  },
});
