import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getActiveTrip,
  getMyAnnouncements,
  getLiveLocationByRoute,
  getMyRoutePref,
  getRouteStops,
  getRoutes,
  getSchedules,
  type ActiveTripResponse,
  type LiveLocationResponse,
  type RouteItem,
  type RouteStop,
  type ScheduleResponse,
} from "../api/endpoints";
import { InstallPrompt } from "../components/InstallPrompt";
import { AdBanner, Button, Card, ErrorState, LoadingState } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n";
import { formatTime12h } from "../utils/polyline";
import {
  deriveTrackingState,
  formatLocalIsoDate,
  resolveDefaultTripType,
  resolveRouteSelection,
} from "../utils/trackingState";

export function Home() {
  const navigate = useNavigate();
  const { student, setSelectedTrip } = useAuth();
  const { lang, t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [route, setRoute] = useState<RouteItem | null>(null);
  const [myStop, setMyStop] = useState<RouteStop | null>(null);
  const [activeTrip, setActiveTrip] = useState<ActiveTripResponse | null>(null);
  const [live, setLive] = useState<LiveLocationResponse | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<ScheduleResponse | null>(null);
  const [hasUnreadAnnouncements, setHasUnreadAnnouncements] = useState(false);

  const tripType = resolveDefaultTripType();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      void getMyAnnouncements(lang)
        .then((anns) => {
          const lastSeen = Number(window.localStorage.getItem('mcb_last_seen_announcement_id') || '0');
          setHasUnreadAnnouncements(anns.some((a) => a.id > lastSeen));
        })
        .catch(() => {});
      const prefs = await getMyRoutePref();
      const sel = resolveRouteSelection(prefs, tripType);
      if (!sel.routeId) {
        setRoute(null);
        setLoading(false);
        return;
      }

      const today = formatLocalIsoDate();
      const [routesList, stopsList, trip, loc, scheds] = await Promise.all([
        getRoutes(),
        getRouteStops(sel.routeId, tripType),
        getActiveTrip(sel.routeId),
        getLiveLocationByRoute(sel.routeId),
        getSchedules(sel.routeId, today, today),
      ]);

      setRoute(routesList.find((r) => r.id === sel.routeId) ?? null);
      setMyStop(stopsList.find((s) => s.stopId === sel.stopId) ?? null);
      setActiveTrip(trip);
      setLive(loc);
      setTodaySchedule(scheds[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errNetwork"));
    } finally {
      setLoading(false);
    }
  }, [tripType, lang, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const greeting =
    new Date().getHours() < 12
      ? t("greetingMorning")
      : new Date().getHours() < 17
      ? t("greetingAfternoon")
      : t("greetingEvening");

  const uiState = deriveTrackingState({
    live,
    activeTrip,
    wasLive: false,
    tripEnded: false,
  });

  const statusLabel =
    todaySchedule && !todaySchedule.running
      ? t("statusNotRunningToday")
      : uiState === "live"
      ? t("statusRunning")
      : uiState === "signal_lost"
      ? t("statusSignalLost")
      : uiState === "waiting_first_ping"
      ? t("waitingFirstPing")
      : t("statusNotStarted");

  const statusClass =
    uiState === "live"
      ? "bg-emerald-100 text-emerald-800"
      : uiState === "signal_lost"
      ? "bg-amber-100 text-amber-900"
      : "bg-slate-100 text-slate-700";

  return (
    <main className="min-h-screen bg-soft-grey pb-24 md:pt-16">
      <header className="bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow px-5 pb-7 pt-6 text-white">
        <div className="mx-auto flex max-w-2xl items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-white/90">{greeting}</p>
            <h1 className="font-heading text-2xl font-bold">
              {student?.name || t("appName")}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate("/announcements")}
            aria-label={t("announcementsTitle")}
            className="relative rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/30"
          >
            {t("announcementsTitle")}
            {hasUnreadAnnouncements ? (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-white ring-2 ring-deep-orange"
              />
            ) : null}
          </button>
        </div>
      </header>

      <div className="mx-auto -mt-4 max-w-2xl space-y-4 px-4">
        <InstallPrompt />

        {loading ? (
          <Card>
            <LoadingState />
          </Card>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !route ? (
          <Card className="space-y-4 text-center">
            <h2 className="font-heading text-xl font-bold text-deep-navy">
              {t("noRouteChosenTitle")}
            </h2>
            <p className="text-sm text-text-secondary">{t("noRouteChosenSub")}</p>
            <Button
              onClick={() => {
                setSelectedTrip("MORNING");
                navigate("/route");
              }}
            >
              {t("routeTitle")}
            </Button>
          </Card>
        ) : (
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  {tripType === "MORNING" ? t("tripMorning") : t("tripEvening")}
                </p>
                <h2 className="font-heading text-xl font-bold text-deep-navy">
                  {route.name}
                </h2>
                {myStop ? (
                  <p className="mt-0.5 text-sm text-text-secondary">
                    {myStop.stopName}
                  </p>
                ) : null}
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass}`}
              >
                {statusLabel}
              </span>
            </div>

            {todaySchedule ? (
              <p className="text-xs text-text-secondary">
                {t("startsAtPrefix")}
                <strong>
                  {formatTime12h(
                    tripType === "MORNING"
                      ? todaySchedule.morningStart
                      : todaySchedule.eveningStart
                  ) || "—"}
                </strong>
                {todaySchedule.note ? ` · ${todaySchedule.note}` : ""}
              </p>
            ) : null}

            {uiState !== "live" &&
            myStop?.typicalArrival &&
            (myStop.sampleCount ?? 0) >= 5 ? (
              <p className="text-xs font-medium text-deep-navy">
                {t("usuallyArrivesAround")}{" "}
                <strong>{formatTime12h(myStop.typicalArrival)}</strong> (
                {t("basedOnTrips").replace("{n}", String(myStop.sampleCount))})
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              <Button
                className="flex-1"
                onClick={() =>
                  navigate(`/track?routeId=${route.id}&trip=${tripType}`)
                }
              >
                {uiState === "live" ? t("trackLiveBtn") : t("viewRouteBtn")}
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate("/schedule")}
              >
                {t("viewScheduleLink")}
              </Button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedTrip(tripType);
                navigate("/route");
              }}
              className="text-xs font-semibold text-electric-blue hover:underline"
            >
              {t("changeRouteOrStopLink")}
            </button>
          </Card>
        )}

        <AdBanner />
      </div>
    </main>
  );
}
