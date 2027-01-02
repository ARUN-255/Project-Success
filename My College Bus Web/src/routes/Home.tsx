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

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return "ST";
  return clean.slice(0, 2).toUpperCase();
}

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
          const lastSeen = Number(window.localStorage.getItem("mcb_last_seen_announcement_id") || "0");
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

  const isRunning = uiState === "live" && (!todaySchedule || todaySchedule.running);
  const statusPillClass = isRunning
    ? "bg-emerald-50 text-emerald-600"
    : uiState === "signal_lost"
    ? "bg-amber-50 text-amber-800"
    : "bg-slate-100 text-slate-600";
  const statusDotClass = isRunning
    ? "bg-emerald-500"
    : uiState === "signal_lost"
    ? "bg-amber-500"
    : "bg-slate-400";

  const schedStart = todaySchedule
    ? formatTime12h(
        tripType === "MORNING" ? todaySchedule.morningStart : todaySchedule.eveningStart
      )
    : "";

  return (
    <main className="min-h-screen bg-soft-grey pb-24 md:pt-20">
      <div className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        {/* Mobile-parity top header */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-extrabold leading-tight text-deep-navy">
              {greeting},{" "}
              <span className="uppercase">{student?.name || t("appName")}</span>
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/announcements")}
              aria-label={t("announcementsTitle")}
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-deep-navy shadow-sm transition hover:bg-white/80"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9ZM13.73 21a2 2 0 0 1-3.46 0"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {hasUnreadAnnouncements ? (
                <span
                  aria-hidden="true"
                  className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-deep-orange ring-2 ring-white"
                />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => navigate("/profile")}
              aria-label={t("tabProfile")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow text-sm font-extrabold text-white shadow-md transition hover:opacity-95"
            >
              {getInitials(student?.name || "")}
            </button>
          </div>
        </header>

        <AdBanner />
        <InstallPrompt />

        {loading ? (
          <Card className="rounded-card bg-white p-6 shadow-sm">
            <LoadingState />
          </Card>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !route ? (
          <Card className="space-y-4 rounded-card bg-white p-6 text-center shadow-sm">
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
          <>
            <Card className="space-y-4 rounded-card border border-border-light/60 bg-white p-5 shadow-[0_8px_28px_rgba(27,20,80,0.06)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-deep-orange via-bright-orange to-golden-yellow text-xs font-extrabold text-white shadow-sm">
                    {`R${route.id}`}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-heading text-lg font-extrabold leading-tight text-deep-navy">
                      {route.name}
                    </h2>
                    <p className="text-xs font-semibold text-text-secondary">
                      {tripType === "MORNING" ? t("tripMorning") : t("tripEvening")}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${statusPillClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
                  {statusLabel}
                </span>
              </div>

              {/* Lavender inner status box matching mobile home.tsx */}
              <div className="space-y-1.5 rounded-2xl bg-soft-grey px-4 py-3.5">
                {myStop ? (
                  <p className="text-sm font-medium text-text-secondary">
                    {lang === "ta"
                      ? `${myStop.stopName} (உங்கள் நிறுத்தம்)`
                      : `To ${myStop.stopName} (your stop)`}
                  </p>
                ) : null}

                {isRunning && live ? (
                  <p className="font-heading text-2xl font-extrabold text-deep-navy">
                    {Math.round(live.speedKmh)} {t("trackSpeedUnit")} · {t("statusRunning")}
                  </p>
                ) : todaySchedule && schedStart ? (
                  <p className="font-heading text-xl font-extrabold text-deep-navy">
                    {t("startsAtPrefix")} {schedStart}
                  </p>
                ) : (
                  <p className="font-heading text-xl font-extrabold text-deep-navy">
                    {statusLabel}
                  </p>
                )}

                {todaySchedule?.note ? (
                  <p className="text-xs text-text-secondary">{todaySchedule.note}</p>
                ) : uiState !== "live" &&
                  myStop?.typicalArrival &&
                  (myStop.sampleCount ?? 0) >= 5 ? (
                  <p className="text-xs text-text-secondary">
                    {t("usuallyArrivesAround")}{" "}
                    <strong className="text-deep-navy">
                      {formatTime12h(myStop.typicalArrival)}
                    </strong>{" "}
                    ({t("basedOnTrips").replace("{n}", String(myStop.sampleCount))})
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => navigate(`/track?routeId=${route.id}&trip=${tripType}`)}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-deep-orange to-bright-orange py-3.5 text-base font-bold text-white shadow-[0_8px_20px_rgba(255,90,31,0.28)] transition hover:opacity-95"
              >
                <span>{uiState === "live" ? t("trackLiveBtn") : t("viewRouteBtn")}</span>
                <span aria-hidden="true">→</span>
              </button>
            </Card>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setSelectedTrip(tripType);
                  navigate("/route");
                }}
                className="text-sm font-semibold text-electric-blue hover:underline"
              >
                {t("changeRouteOrStopLink")}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
