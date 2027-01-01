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
  const { t } = useLanguage();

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
      setBusNumber(
        busesList.find((b) => b.id === foundRoute.busId)?.busNumber ?? ""
      );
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
              lastSnapTimeRef.current == null
                ? 5
                : (nowMs - lastSnapTimeRef.current) / 1000;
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

  const eta = useMemo(() => {
    if (!live || !studentStop || stopDistMap[studentStop.stopId] == null) return null;
    const stopDist = stopDistMap[studentStop.stopId];
    const remaining = stopDist - busProgressM;
    if (remaining < -100) return { passed: true as const };
    const speed = computeMedianSpeedKmh(recentSpeeds);
    const schedTime =
      tripType === "MORNING" ? studentStop.morningTime : studentStop.eveningTime;
    return {
      passed: false as const,
      ...computeEtaDetails(remaining, speed, schedTime),
    };
  }, [live, studentStop, stopDistMap, busProgressM, recentSpeeds, tripType]);

  const handleRequestNotRunning = async () => {
    if (!route) return;
    setRequestLoading(true);
    try {
      const resp = await createBusRequest(route.id, tripType);
      setRequestCount(resp.routeRequestCount);
      const suffix =
        resp.routeRequestCount === 1
          ? t("reqCountOneSuffix")
          : t("reqCountSuffix");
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
            countResp.count === 1
              ? t("reqCountOneSuffix")
              : t("reqCountSuffix");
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
        : "bg-emerald-100 text-emerald-800"
      : uiState === "signal_lost"
      ? "bg-amber-100 text-amber-900"
      : "bg-slate-100 text-slate-700";

  return (
    <main className="flex min-h-screen flex-col bg-soft-grey pb-20 md:pt-14">
      <div className="relative h-[52vh] min-h-[320px] w-full md:h-[58vh]">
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

        <div className="pointer-events-none absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-white/95 px-3.5 py-1.5 shadow sm:rounded-full">
            <span className="min-w-0 truncate font-heading text-sm font-bold text-deep-navy">
              {route.name}
            </span>
            {busNumber ? (
              <span className="shrink-0 text-xs font-medium text-text-secondary">
                {busNumber}
              </span>
            ) : null}
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chipColor}`}>
              {chipLabel}
            </span>
          </div>

          {busPos && !followBus ? (
            <button
              type="button"
              onClick={() => setFollowBus(true)}
              className="pointer-events-auto rounded-full bg-deep-navy px-3 py-1.5 text-xs font-semibold text-white shadow"
            >
              {t("trackRecenterBtn")}
            </button>
          ) : null}
        </div>
      </div>

      <div className="mx-auto w-full max-w-2xl space-y-3 px-4 pt-4">
        {missingEveningPref ? (
          <Card className="flex items-center justify-between gap-3 border-amber-300 bg-amber-50 p-3.5">
            <span className="text-xs font-semibold text-amber-900">
              {t("trackChooseEveningBanner")}
            </span>
            <Button
              variant="outline"
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                setSelectedTrip("EVENING");
                navigate("/route");
              }}
            >
              {t("changeRouteLink")}
            </Button>
          </Card>
        ) : null}

        <Card className="space-y-3">
          {uiState === "trip_ended" ? (
            <div>
              <h2 className="font-heading text-lg font-bold text-deep-navy">
                {t("trackTripEndedTitle")}
              </h2>
              <p className="text-sm text-text-secondary">
                {t("trackTripEndedSub")}
              </p>
            </div>
          ) : uiState === "signal_lost" && live ? (
            <div>
              <h2 className="font-heading text-lg font-bold text-amber-900">
                {t("statusSignalLost")}
              </h2>
              <p className="text-sm text-text-secondary">
                {t("lastSeenPrefix")}
                {live.ageSeconds}
                {t("lastSeenSuffix")}
              </p>
            </div>
          ) : uiState === "not_started" || uiState === "waiting_first_ping" ? (
            <div className="space-y-2">
              <h2 className="font-heading text-lg font-bold text-deep-navy">
                {uiState === "waiting_first_ping"
                  ? t("waitingFirstPing")
                  : t("trackNotStartedTitle")}
              </h2>
              <p className="text-sm text-text-secondary">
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
                  {requestCount === 1
                    ? t("reqCountOneSuffix")
                    : t("reqCountSuffix")}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              {eta?.passed ? (
                <p className="font-semibold text-deep-navy">
                  {t("trackPassedYourStop")}
                </p>
              ) : eta ? (
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-heading text-xl font-bold text-deep-navy">
                      {t("trackAboutPrefix")}
                      {eta.minutes} {t("trackMinUnit")}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {t("trackArrivesAtPrefix")}
                      {eta.arrivalTimeLabel}
                      {studentStop ? ` · ${studentStop.stopName}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      eta.statusKind === "late_red"
                        ? "bg-red-100 text-red-800"
                        : eta.statusKind === "late_amber"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {eta.statusKind === "early"
                      ? t("trackEarly")
                      : eta.statusKind === "ontime"
                      ? t("trackOnTime")
                      : `${eta.lateMinutes}${t("trackLateSuffix")}`}
                  </span>
                </div>
              ) : null}

              {live ? (
                <p className="text-xs text-text-secondary">
                  {Math.round(live.speedKmh)} {t("trackSpeedUnit")} ·{" "}
                  {t("trackUpdatedPrefix")}
                  {live.ageSeconds}
                  {t("trackUpdatedSuffix")}
                </p>
              ) : null}
            </div>
          )}
        </Card>

        <AdBanner />
      </div>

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
