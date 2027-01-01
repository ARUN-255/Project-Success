import { useCallback, useEffect, useState } from "react";
import {
  getMyRoutePref,
  getRoutes,
  getSchedules,
  type RouteItem,
  type ScheduleResponse,
} from "../api/endpoints";
import { AdBanner, Card, ErrorState, LoadingState } from "../components/ui";
import { useLanguage } from "../i18n";
import { formatTime12h } from "../utils/polyline";
import {
  formatLocalIsoDate,
  resolveDefaultTripType,
  resolveRouteSelection,
} from "../utils/trackingState";

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalIsoDate(d);
}

export function Schedule() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [route, setRoute] = useState<RouteItem | null>(null);
  const [rows, setRows] = useState<ScheduleResponse[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const prefs = await getMyRoutePref();
      const sel = resolveRouteSelection(prefs, resolveDefaultTripType());
      if (!sel.routeId) {
        setRoute(null);
        setRows([]);
        setLoading(false);
        return;
      }
      const [routesList, scheds] = await Promise.all([
        getRoutes(),
        getSchedules(sel.routeId, addDaysIso(0), addDaysIso(13)),
      ]);
      setRoute(routesList.find((r) => r.id === sel.routeId) ?? null);
      setRows(scheds);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("errNetwork"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-6 pb-24 md:pt-20">
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-deep-navy">
            {t("scheduleTitle")}
          </h1>
          <p className="text-sm text-text-secondary">
            {route ? `${route.name} · ` : ""}
            {t("scheduleSubtitle")}
          </p>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : rows.length === 0 ? (
          <Card>
            <p className="text-center text-sm text-text-secondary">
              {t("scheduleEmpty")}
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {rows.map((row) => (
              <Card key={row.id} className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-heading text-base font-bold text-deep-navy">
                    {row.runDate}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      row.running
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {row.running ? t("scheduleRunning") : t("scheduleHoliday")}
                  </span>
                </div>

                {row.running ? (
                  <div className="grid grid-cols-1 gap-2 text-xs text-text-secondary sm:grid-cols-2">
                    <div>
                      <span className="font-semibold text-deep-navy">
                        {t("tripMorning")}:{" "}
                      </span>
                      {row.morningStart && row.morningEnd
                        ? `${formatTime12h(row.morningStart)} – ${formatTime12h(
                            row.morningEnd
                          )}`
                        : t("scheduleNoTimes")}
                    </div>
                    <div>
                      <span className="font-semibold text-deep-navy">
                        {t("tripEvening")}:{" "}
                      </span>
                      {row.eveningStart && row.eveningEnd
                        ? `${formatTime12h(row.eveningStart)} – ${formatTime12h(
                            row.eveningEnd
                          )}`
                        : t("scheduleNoTimes")}
                    </div>
                  </div>
                ) : null}

                {row.note ? (
                  <p className="rounded-badge bg-soft-grey px-3 py-1.5 text-xs text-text-secondary">
                    <span className="font-semibold text-deep-navy">
                      {t("scheduleNotePrefix")}
                    </span>
                    {row.note}
                  </p>
                ) : null}
              </Card>
            ))}
          </div>
        )}

        <AdBanner />
      </div>
    </main>
  );
}
