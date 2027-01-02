import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../api/client";
import {
  createBusRequest,
  getActiveTrip,
  getBusRequestCount,
  getBuses,
  getLiveLocationByRoute,
  getMyRoutePref,
  getRoutePath,
  getRouteStops,
  getRoutes,
  getSchedules,
  type ActiveTripResponse,
  type LiveLocationResponse,
  type RouteItem,
  type RouteStop,
  type ScheduleResponse,
  type TripType,
} from "../api/endpoints";
import { LiveMap } from "../components/LiveMap";
import { AdBanner, Button, Card, ErrorState, LoadingState, Toast } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";
import {
  computeEtaDetails,
  computeMaxAdvanceMeters,
  computeMedianSpeedKmh,
  cumulativeDistancesMeters,
  decodePolyline,
  formatTime12h,
  snapToPath,
  type LatLng,
} from "../utils/polyline";
import {
  deriveTrackingState,
  formatLocalIsoDate,
  POLL_BACKOFF_STEPS_MS,
  POLL_BASE_MS,
  resolveDefaultTripType,
  resolveRouteSelection,
} from "../utils/trackingState";

export function Track() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setSelectedTrip } = useAuth();
  const { lang, t } = useLanguage();

  const requestedRouteId = useMemo(() => {
    const raw = Number(searchParams.get("routeId"));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }, [searchParams]);

  const tripType: TripType = useMemo(() => {
    const raw = searchParams.get("trip");
    if (raw === "MORNING" || raw === "EVENING") return raw;
    return resolveDefaultTripType();
  }, [searchParams]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [route, setRoute] = useState<RouteItem | null>(null);
  const [busNumber, setBusNumber] = useState("");
  const [stops, setStops] = useState<RouteStop[]>([]);
  const [studentStopId, setStudentStopId] = useState<number | null>(null);
  const [missingEveningPref, setMissingEveningPref] = useState(false);
  const [todaySchedule, setTodaySchedule] = useState<ScheduleResponse | null>(null);

  const [pathPoints, setPathPoints] = useState<LatLng[]>([]);
  const [cumDists, setCumDists] = useState<number[]>([]);
  const [stopDistMap, setStopDistMap] = useState<Record<number, number>>({});

  const [activeTrip, setActiveTrip] = useState<ActiveTripResponse | null>(null);
  const [live, setLive] = useState<LiveLocationResponse | null>(null);
  const [wasLive, setWasLive] = useState(false);
  const [tripEnded, setTripEnded] = useState(false);
  const [busProgressM, setBusProgressM] = useState(0);
  const [busPos, setBusPos] = useState<LatLng | null>(null);
  const [busBearingDeg, setBusBearingDeg] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [recentSpeeds, setRecentSpeeds] = useState<number[]>([]);
  const [followBus, setFollowBus] = useState(true);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestCount, setRequestCount] = useState<number | null>(null);
  const [showAttribution, setShowAttribution] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: "info" | "success" | "error" } | null>(null);

  const lastProgressRef = useRef<number | null>(null);
  const lastSnapTimeRef = useRef<number | null>(null);
  const backoffIdxRef = useRef(0);
  const wasLiveRef = useRef(false);

  const loadBundle = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const prefs = await getMyRoutePref();
      const sel = resolveRouteSelection(prefs, tripType, requestedRouteId);
      if (!sel.routeId) {
        navigate("/route", { replace: true });
        return;
      }
      setMissingEveningPref(sel.missingEveningPref);
      setStudentStopId(sel.stopId);

      const today = formatLocalIsoDate();
      const [routesList, busesList, stopsList, scheds] = await Promise.all([
        getRoutes(),
        getBuses(),
        getRouteStops(sel.routeId, tripType),
        getSchedules(sel.routeId, today, today),
      ]);

      const foundRoute = routesList.find((r) => r.id === sel.routeId) ?? null;
      if (!foundRoute) {
        navigate("/home", { replace: true });
        return;
      }
      setRoute(foundRoute);
      setBusNumber(busesList.find((b) => b.id === foundRoute.busId)?.busNumber ?? "");
      setStops(stopsList);
      setTodaySchedule(scheds[0] ?? null);

      try {
        const pathResp = await getRoutePath(sel.routeId, tripType);
        const pts = decodePolyline(pathResp.polyline);
        setPathPoints(pts);
        setCumDists(cumulativeDistancesMeters(pts));
        const map: Record<number, number> = {};
        for (const s of pathResp.stops) {
          if (s.distanceAlongM != null) map[s.stopId] = s.distanceAlongM;
        }
        setStopDistMap(map);
      } catch {
        setPathPoints([]);
        setCumDists([]);
        setStopDistMap({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errNetwork"));
    } finally {
      setLoading(false);
    }
  }, [tripType, requestedRouteId, navigate, t]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  // Poll live location & active trip every 5s (with backoff), pausing when tab is hidden
  useEffect(() => {
    if (!route) return;
    let cancelled = false;
    let timer: number | undefined;

    const scheduleNext = (ms: number) => {
      if (cancelled || document.hidden) return;
      timer = window.setTimeout(() => {
        void poll();
      }, ms);
    };

    const poll = async () => {
      if (cancelled || document.hidden) return;
      try {
        const [trip, loc] = await Promise.all([
          getActiveTrip(route.id),
          getLiveLocationByRoute(route.id),
        ]);
        if (cancelled) return;
        backoffIdxRef.current = 0;
        setActiveTrip(trip);
        setLive(loc);

        if (loc) {
          wasLiveRef.current = true;
          setWasLive(true);
          setTripEnded(false);
          setRecentSpeeds((prev) => [...prev.slice(-4), Math.max(0, loc.speedKmh)]);

          if (pathPoints.length >= 2 && cumDists.length >= 2) {
            const nowMs = Date.now();
            const elapsedSec =
              lastSnapTimeRef.current == null ? 5 : (nowMs - lastSnapTimeRef.current) / 1000;
            const maxAdvance = computeMaxAdvanceMeters(loc.speedKmh, elapsedSec);
            const snapped = snapToPath(
              pathPoints,
              cumDists,
              loc.lat,
              loc.lon,
              lastProgressRef.current,
              50,
              80,
              maxAdvance
            );
            lastProgressRef.current = snapped.progressM;
            lastSnapTimeRef.current = nowMs;
            setBusProgressM(snapped.progressM);
            setBusPos(snapped.snapped);
            setOffRoute(snapped.offRoute);
            setBusBearingDeg(0);
          } else {
            setBusPos({ lat: loc.lat, lon: loc.lon });
            setOffRoute(false);
          }
        } else if (wasLiveRef.current && !trip) {
          setTripEnded(true);
        }

        scheduleNext(POLL_BASE_MS);
      } catch {
        const step =
          POLL_BACKOFF_STEPS_MS[
            Math.min(backoffIdxRef.current, POLL_BACKOFF_STEPS_MS.length - 1)
          ];
        backoffIdxRef.current += 1;
        scheduleNext(step);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timer) window.clearTimeout(timer);
      } else {
        void poll();
      }
    };

    void poll();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [route, pathPoints, cumDists]);

  const studentStop = useMemo(
    () => stops.find((s) => s.stopId === studentStopId) ?? null,
    [stops, studentStopId]
  );

  const uiState = deriveTrackingState({
    live,
    activeTrip,
    wasLive,
    tripEnded,
  });

  const sortedStops = useMemo(
    () => [...stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder),
    [stops]
  );

  const studentStopDistM =
    studentStop != null ? stopDistMap[studentStop.stopId] ?? null : null;

  const eta = useMemo(() => {
    if (!live || !studentStop || studentStopDistM == null || offRoute) return null;
    const remaining = studentStopDistM - busProgressM;
    if (remaining < -100) return { passed: true as const };
    const speed = computeMedianSpeedKmh(recentSpeeds);
    const schedTime =
      tripType === "MORNING" ? studentStop.morningTime : studentStop.eveningTime;
    return {
      passed: false as const,
      remainingM: Math.max(0, remaining),
      ...computeEtaDetails(Math.max(0, remaining), speed, schedTime),
    };
  }, [live, studentStop, studentStopDistM, offRoute, busProgressM, recentSpeeds, tripType]);

  const passedMinsAgo = useMemo(() => {
    if (!eta?.passed || studentStopDistM == null || !live) return null;
    const pastMeters = Math.max(0, busProgressM - studentStopDistM);
    const med = computeMedianSpeedKmh(recentSpeeds);
    const speed = med > 3 ? med : live.speedKmh ?? 0;
    if (!Number.isFinite(pastMeters) || !Number.isFinite(speed) || speed < 3) return null;
    return Math.max(1, Math.round(((pastMeters / 1000) / speed) * 60));
  }, [eta, studentStopDistM, busProgressM, recentSpeeds, live]);

  const nextStop = useMemo(() => {
    if (sortedStops.length === 0) return null;
    return (
      sortedStops.find((s) => {
        const d = stopDistMap[s.stopId];
        return d != null && Number.isFinite(d) && d > busProgressM + 30;
      }) ?? null
    );
  }, [sortedStops, stopDistMap, busProgressM]);

  const finalStop = sortedStops.length > 0 ? sortedStops[sortedStops.length - 1] : null;
  const destName =
    finalStop?.stopName ??
    (tripType === "MORNING"
      ? lang === "ta"
        ? "கல்லூரி"
        : "college"
      : lang === "ta"
      ? "இலக்கு"
      : "destination");

  const finalStopEta = useMemo(() => {
    if (!live || !finalStop || offRoute) return null;
    const d = stopDistMap[finalStop.stopId];
    if (d == null || !Number.isFinite(d)) return null;
    const rem = Math.max(0, d - busProgressM);
    const speed = computeMedianSpeedKmh(recentSpeeds);
    const sched = tripType === "MORNING" ? finalStop.morningTime : finalStop.eveningTime;
    return computeEtaDetails(rem, speed, sched);
  }, [live, finalStop, offRoute, stopDistMap, busProgressM, recentSpeeds, tripType]);

  const handleRequestNotRunning = async () => {
    if (!route) return;
    setRequestLoading(true);
    try {
      const resp = await createBusRequest(route.id, tripType);
      setRequestCount(resp.routeRequestCount);
      const suffix =
        resp.routeRequestCount === 1 ? t("reqCountOneSuffix") : t("reqCountSuffix");
      setToast({
        msg: `${t("reqSentTitle")}. ${resp.routeRequestCount}${suffix}.`,
        kind: "success",
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        try {
          const countResp = await getBusRequestCount(route.id, tripType);
          setRequestCount(countResp.count);
          const suffix =
            countResp.count === 1 ? t("reqCountOneSuffix") : t("reqCountSuffix");
          setToast({
            msg: `${t("reqAlreadyTitle")}. ${countResp.count}${suffix}.`,
            kind: "info",
          });
        } catch {
          setToast({ msg: t("reqAlreadyTitle"), kind: "info" });
        }
      } else if (err instanceof ApiError) {
        setToast({ msg: err.message || t("reqOutsideWindow"), kind: "error" });
      } else {
        setToast({ msg: t("errNetwork"), kind: "error" });
      }
    } finally {
      setRequestLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-soft-grey px-4 py-12 md:pt-20">
        <LoadingState />
      </main>
    );
  }

  if (error || !route) {
    return (
      <main className="min-h-screen bg-soft-grey px-4 py-12 md:pt-20">
        <div className="mx-auto max-w-lg">
          <ErrorState message={error || t("errGeneric")} onRetry={loadBundle} />
        </div>
      </main>
    );
  }

  const chipLabel =
    uiState === "live"
      ? offRoute
        ? t("trackOffRouteChip")
        : t("trackLiveChip")
      : uiState === "signal_lost"
      ? t("trackStaleChip")
      : uiState === "trip_ended"
      ? t("trackTripEndedChip")
      : t("trackScheduledChip");

  const chipColor =
    uiState === "live"
      ? offRoute
        ? "bg-amber-100 text-amber-900"
        : "bg-emerald-50 text-emerald-600"
      : uiState === "signal_lost"
      ? "bg-amber-50 text-amber-800"
      : "bg-slate-100 text-slate-600";

  const chipDot =
    uiState === "live" && !offRoute
      ? "bg-emerald-500"
      : uiState === "signal_lost" || offRoute
      ? "bg-amber-500"
      : "bg-slate-400";

  const speedRingClass =
    live && live.speedKmh > 75
      ? "border-error"
      : live && live.speedKmh > 55
      ? "border-bright-orange"
      : "border-[#14B85A]";

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-soft-grey md:pt-14">
      {/* Full-screen MapLibre background */}
      <div className="absolute inset-0 md:top-14">
        <LiveMap
          pathPoints={pathPoints}
          cumDists={cumDists}
          stops={stops}
          studentStop={studentStop}
          busPos={busPos}
          busBearingDeg={busBearingDeg}
          busProgressM={busProgressM}
          isLive={Boolean(live)}
          yourStopLabel={t("trackYourStopPin")}
          missingKeyLabel={t("trackMissingMapKey")}
          followBus={followBus}
          onUserPan={() => setFollowBus(false)}
        />
      </div>

      {/* Minimal top floating bar: back arrow + Live pill */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex items-center justify-between gap-2 md:top-[4.25rem]">
        <button
          type="button"
          onClick={() => navigate("/home")}
          aria-label={t("goBack")}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-deep-navy shadow-md transition hover:bg-slate-50"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M12.5 5L7.5 10L12.5 15"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 shadow-md backdrop-blur">
          <span className="max-w-[140px] truncate font-heading text-xs font-bold text-deep-navy sm:max-w-xs">
            {route.name}
          </span>
          {busNumber ? (
            <span className="hidden text-xs font-medium text-text-secondary sm:inline">
              {busNumber}
            </span>
          ) : null}
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chipColor}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${chipDot}`} />
            {chipLabel}
          </span>
        </div>
      </div>

      {/* Floating bottom sheet stack: speedometer + Recenter + fused MapLibre tab + card + pinned ad */}
      <div className="pointer-events-none fixed bottom-[70px] left-0 right-0 z-20 mx-auto w-full max-w-2xl px-3 md:bottom-4">
        {missingEveningPref ? (
          <Card className="pointer-events-auto mb-2 flex items-center justify-between gap-3 border border-amber-300 bg-amber-50 p-3 shadow-sm">
            <span className="text-xs font-semibold text-amber-900">
              {t("trackChooseEveningBanner")}
            </span>
            <Button
              variant="outline"
              className="px-3 py-1 text-xs"
              onClick={() => {
                setSelectedTrip("EVENING");
                navigate("/route");
              }}
            >
              {t("changeRouteLink")}
            </Button>
          </Card>
        ) : null}

        {/* Floating controls row above card */}
        <div className="mb-2 flex items-end justify-between gap-2 px-1">
          <div>
            {live ? (
              <div
                className={`pointer-events-auto flex h-16 w-16 flex-col items-center justify-center rounded-full border-[3px] bg-white shadow-md ${speedRingClass}`}
              >
                <span className="font-heading text-lg font-extrabold leading-none text-deep-navy">
                  {Math.max(0, Math.round(live.speedKmh))}
                </span>
                <span className="text-[10px] font-semibold text-text-secondary">
                  {t("trackSpeedUnit")}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col items-end gap-2">
            {busPos && !followBus ? (
              <button
                type="button"
                onClick={() => setFollowBus(true)}
                className="pointer-events-auto rounded-full border border-border-light bg-white px-4 py-2 text-xs font-bold text-deep-navy shadow-md transition hover:bg-soft-grey"
              >
                {t("trackRecenterBtn")}
              </button>
            ) : null}
          </div>
        </div>

        {/* Seamless fused MapLibre (i) tab + white floating card */}
        <div className="pointer-events-auto">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAttribution(true)}
              aria-label="Map attribution"
              className="relative z-10 -mb-px flex items-center gap-1 rounded-t-[10px] border border-b-0 border-border-light bg-white px-2.5 py-1 text-[10px] font-bold text-deep-navy transition hover:bg-soft-grey"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z"
                  fill="#1D4ED8"
                />
              </svg>
              <span>MapLibre</span>
              <span className="flex h-3 w-3 items-center justify-center rounded-full border border-slate-400 text-[8px] font-bold leading-none text-slate-600">
                i
              </span>
            </button>
          </div>

          <div className="max-h-[36vh] overflow-y-auto rounded-card rounded-tr-none border border-border-light bg-white shadow-[0_-4px_24px_rgba(27,20,80,0.08)]">
            {uiState === "trip_ended" ? (
              <div className="flex flex-col items-center justify-center gap-3 px-5 py-6 text-center">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <span className="mcb-pulse-ring absolute h-14 w-14 rounded-full bg-[#14B85A]" />
                  <span className="mcb-arrival-pop relative flex h-14 w-14 items-center justify-center rounded-full bg-[#14B85A] shadow-[0_6px_16px_rgba(20,184,90,0.3)]">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5.5 12.5L10 17L18.5 7.5"
                        stroke="#FFFFFF"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </div>
                <div className="mcb-fade-up space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#14B85A]" />
                    {lang === "ta" ? "பாதுகாப்பாக வந்தடைந்தது" : "Arrived safely"}
                  </span>
                  <h2 className="font-heading text-xl font-extrabold text-deep-navy">
                    {lang === "ta"
                      ? `பேருந்து ${destName} அடைந்தது!`
                      : `Bus reached ${destName}!`}
                  </h2>
                  <p className="text-sm text-text-secondary">
                    {tripType === "MORNING"
                      ? lang === "ta"
                        ? "இனிய நாளாக அமையட்டும்!"
                        : "Have a great day ahead!"
                      : lang === "ta"
                      ? "நாளை சந்திப்போம்!"
                      : "Drop-off complete · See you tomorrow!"}
                  </p>
                </div>
              </div>
            ) : uiState === "signal_lost" && live ? (
              <div className="p-4">
                <div className="space-y-1 rounded-2xl bg-amber-50 p-4">
                  <h2 className="font-heading text-lg font-bold text-amber-900">
                    {t("statusSignalLost")}
                  </h2>
                  <p className="text-sm text-text-secondary">
                    {t("lastSeenPrefix")}
                    {live.ageSeconds}
                    {t("lastSeenSuffix")}
                  </p>
                </div>
              </div>
            ) : uiState === "not_started" || uiState === "waiting_first_ping" ? (
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-deep-navy">
                    {uiState === "waiting_first_ping"
                      ? t("waitingFirstPing")
                      : t("trackNotStartedTitle")}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                    {t("trackScheduledChip")}
                  </span>
                </div>
                <p className="rounded-2xl bg-soft-grey p-3 text-xs text-text-secondary">
                  {todaySchedule
                    ? `${t("startsAtPrefix")}${formatTime12h(
                        tripType === "MORNING"
                          ? todaySchedule.morningStart
                          : todaySchedule.eveningStart
                      )}. `
                    : ""}
                  {t("trackWaitDriverNote")} {t("trackPlannedRouteNote")}
                </p>
                <Button
                  variant="outline"
                  loading={requestLoading}
                  onClick={handleRequestNotRunning}
                  className="w-full"
                >
                  {t("reqNotRunningBtn")}
                </Button>
                {requestCount != null ? (
                  <p className="text-center text-xs text-text-secondary">
                    {requestCount}
                    {requestCount === 1 ? t("reqCountOneSuffix") : t("reqCountSuffix")}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3 p-4">
                {/* Lavender ETA box */}
                <div className="space-y-1 rounded-2xl bg-soft-grey p-4">
                  {studentStop ? (
                    <p className="text-xs font-semibold text-text-secondary">
                      {lang === "ta"
                        ? `${studentStop.stopName} (உங்கள் நிறுத்தம்)`
                        : `To ${studentStop.stopName} (your stop)`}
                    </p>
                  ) : null}

                  {eta?.passed ? (
                    <div className="space-y-0.5">
                      <p className="font-heading text-xl font-extrabold text-deep-navy">
                        {t("trackPassedYourStop")}
                      </p>
                      {passedMinsAgo != null ? (
                        <p className="text-xs font-semibold text-text-secondary">
                          {lang === "ta"
                            ? `சுமார் ${passedMinsAgo} நிமிடங்களுக்கு முன்பு கடந்துவிட்டது`
                            : `Crossed ~${passedMinsAgo} min ago`}
                        </p>
                      ) : null}
                    </div>
                  ) : eta ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading text-2xl font-extrabold text-deep-navy">
                          {t("trackAboutPrefix")}
                          {eta.minutes} {t("trackMinUnit")}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            eta.statusKind === "late_red"
                              ? "bg-red-100 text-red-700"
                              : eta.statusKind === "late_amber"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-50 text-emerald-600"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              eta.statusKind === "late_red"
                                ? "bg-red-500"
                                : eta.statusKind === "late_amber"
                                ? "bg-amber-500"
                                : "bg-[#14B85A]"
                            }`}
                          />
                          {eta.statusKind === "early"
                            ? t("trackEarly")
                            : eta.statusKind === "ontime"
                            ? t("trackOnTime")
                            : `${eta.lateMinutes}${t("trackLateSuffix")}`}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-deep-navy">
                        {t("trackArrivesAtPrefix")}
                        {eta.arrivalTimeLabel}
                      </p>
                      {live ? (
                        <p className="text-xs text-text-secondary">
                          {eta.remainingM >= 1000
                            ? `${(eta.remainingM / 1000).toFixed(1)} km away`
                            : `${Math.round(eta.remainingM)} m away`}{" "}
                          · {t("trackUpdatedPrefix")}
                          {live.ageSeconds}
                          {t("trackUpdatedSuffix")}
                        </p>
                      ) : null}
                    </>
                  ) : live ? (
                    <p className="text-xs text-text-secondary">
                      {Math.round(live.speedKmh)} {t("trackSpeedUnit")} ·{" "}
                      {t("trackUpdatedPrefix")}
                      {live.ageSeconds}
                      {t("trackUpdatedSuffix")}
                    </p>
                  ) : null}

                  {finalStop && finalStopEta ? (
                    <p
                      className={`pt-0.5 text-xs font-bold ${
                        finalStopEta.statusKind === "late_red"
                          ? "text-error"
                          : finalStopEta.statusKind === "late_amber"
                          ? "text-amber-600"
                          : "text-[#14B85A]"
                      }`}
                    >
                      {finalStop.stopName} · est. {finalStopEta.arrivalTimeLabel}
                    </p>
                  ) : null}
                </div>

                {/* Highlighted Next stop pill */}
                {nextStop ? (
                  <div className="rounded-2xl bg-[#FFF3E8] px-4 py-2.5">
                    <p className="font-heading text-sm font-bold text-deep-navy">
                      Next: {nextStop.stopName}
                    </p>
                  </div>
                ) : null}

                {/* Stitch-style stop timeline with green checkmarks on passed stops */}
                {sortedStops.length > 0 ? (
                  <div className="pt-1">
                    {sortedStops.map((s, idx) => {
                      const d = stopDistMap[s.stopId];
                      const isPassed = d != null && busProgressM > d + 60;
                      const isNext = nextStop?.stopId === s.stopId;
                      const isMine = studentStop?.stopId === s.stopId;
                      const schedTime = formatTime12h(
                        tripType === "MORNING" ? s.morningTime : s.eveningTime
                      );
                      const isFirst = idx === 0;
                      const isLast = idx === sortedStops.length - 1;
                      const railPassedTop = isPassed || isNext;
                      const railPassedBot = isPassed;

                      return (
                        <div
                          key={s.stopId}
                          className={`flex items-center justify-between gap-2 rounded-xl px-2 py-2.5 ${
                            isNext ? "bg-[#FFF3E8]" : ""
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <div className="relative flex w-6 shrink-0 items-center justify-center self-stretch">
                              {!isFirst ? (
                                <span
                                  className={`absolute top-0 bottom-1/2 w-[2.5px] ${
                                    railPassedTop ? "bg-deep-orange" : "bg-border-light"
                                  }`}
                                />
                              ) : null}
                              {!isLast ? (
                                <span
                                  className={`absolute top-1/2 bottom-0 w-[2.5px] ${
                                    railPassedBot ? "bg-deep-orange" : "bg-border-light"
                                  }`}
                                />
                              ) : null}

                              {isNext ? (
                                <span className="relative z-10 flex h-5 w-5 items-center justify-center rounded-full bg-deep-orange">
                                  <span className="h-2 w-2 rounded-full bg-white" />
                                </span>
                              ) : isPassed ? (
                                <span
                                  className={`relative z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#14B85A] ${
                                    isMine ? "ring-2 ring-deep-orange" : ""
                                  }`}
                                >
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                    <path
                                      d="M5.5 12.5L10 17L18.5 7.5"
                                      stroke="#FFFFFF"
                                      strokeWidth="3.2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </span>
                              ) : (
                                <span
                                  className={`relative z-10 h-4 w-4 rounded-full bg-white ${
                                    isMine
                                      ? "border-[3px] border-deep-orange"
                                      : "border-2 border-deep-navy"
                                  }`}
                                />
                              )}
                            </div>

                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`truncate text-sm ${
                                  isNext
                                    ? "font-bold text-deep-orange"
                                    : isPassed
                                    ? "text-text-secondary"
                                    : isMine
                                    ? "font-bold text-deep-navy"
                                    : "text-deep-navy"
                                }`}
                              >
                                {s.stopName}
                              </span>
                              {isMine ? (
                                <span className="shrink-0 rounded-full bg-[#FFF3E8] px-2 py-0.5 text-[11px] font-bold text-deep-orange">
                                  {lang === "ta" ? "நீங்கள்" : "You"}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <span
                            className={`shrink-0 text-xs tabular-nums ${
                              isNext
                                ? "font-bold text-deep-orange"
                                : "text-text-secondary"
                            }`}
                          >
                            {schedTime}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                {/* Swiggy-style bold muted footer */}
                <div className="space-y-2 px-1 pb-2 pt-6">
                  <p className="whitespace-pre-line font-heading text-4xl font-black leading-[1.05] tracking-tight text-slate-500/40">
                    {"Never miss\nyour bus"}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-500/80">
                    <span>Made with</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                        fill="#EF4444"
                      />
                    </svg>
                    <span>for students</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Pinned stationary ad bar below floating card */}
        <div className="pointer-events-auto mt-2 overflow-hidden rounded-card">
          <AdBanner />
        </div>
      </div>

      {/* Attribution dialog */}
      {showAttribution ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowAttribution(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs">
          <Card className="w-full space-y-3 rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-heading text-base font-bold text-deep-navy">
              Map Attribution
            </h3>
            <p className="text-xs leading-relaxed text-text-secondary">
              © OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors
              <br />
              Powered by MapLibre
            </p>
            <Button
              variant="outline"
              className="w-full py-2 text-xs"
              onClick={() => setShowAttribution(false)}
            >
              Close
            </Button>
          </Card>
          </div>
        </div>
      ) : null}

      {toast ? (
        <Toast
          message={toast.msg}
          kind={toast.kind}
          onClose={() => setToast(null)}
        />
      ) : null}
    </main>
  );
}
