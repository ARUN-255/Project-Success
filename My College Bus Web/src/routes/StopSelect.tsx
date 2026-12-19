import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  getRouteStops,
  saveMyRoutePref,
  type RouteStop,
} from "../api/endpoints";
import { Button, Card, ErrorState, LoadingState } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useQuery } from "../hooks/useQuery";
import { useLanguage } from "../i18n";
import { formatTime12h } from "../utils/polyline";

export function StopSelect() {
  const navigate = useNavigate();
  const { selectedRoute, selectedTrip } = useAuth();
  const { t } = useLanguage();
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const { data: stops, loading, error, refetch } = useQuery<RouteStop[]>(
    () => getRouteStops(selectedRoute!.id, selectedTrip),
    [selectedRoute?.id, selectedTrip],
    Boolean(selectedRoute)
  );

  if (!selectedRoute) {
    return <Navigate to="/route" replace />;
  }

  const handleSave = async () => {
    if (!selectedStopId) return;
    setSaving(true);
    setSaveError("");
    try {
      await saveMyRoutePref(selectedRoute.id, selectedStopId, selectedTrip);
      navigate("/home", { replace: true });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t("errGeneric"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-soft-grey px-4 py-8 pb-24 md:pt-20">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate("/route")}
            className="text-sm font-semibold text-electric-blue hover:underline"
          >
            ← {t("changeRouteLink")}
          </button>
          <span className="rounded-full bg-deep-navy/10 px-3 py-1 text-xs font-semibold text-deep-navy">
            {selectedTrip === "MORNING" ? t("tripMorning") : t("tripEvening")}
          </span>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-electric-blue">
            {selectedRoute.name}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-deep-navy">
            {selectedTrip === "MORNING"
              ? t("stopTitleMorning")
              : t("stopTitleEvening")}
          </h1>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : (
          <Card className="space-y-2 p-3">
            {(stops ?? []).map((stop) => {
              const active = selectedStopId === stop.stopId;
              const timeStr =
                selectedTrip === "MORNING"
                  ? stop.morningTime
                  : stop.eveningTime;
              return (
                <button
                  key={stop.stopId}
                  type="button"
                  onClick={() => setSelectedStopId(stop.stopId)}
                  className={`flex w-full items-center justify-between rounded-badge border p-3.5 text-left transition ${
                    active
                      ? "border-electric-blue bg-electric-blue/5"
                      : "border-transparent hover:bg-soft-grey"
                  }`}
                >
                  <div>
                    <p className="font-semibold text-deep-navy">
                      {stop.stopName}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatTime12h(timeStr)}
                    </p>
                  </div>
                  {active ? (
                    <span className="rounded-full bg-electric-blue px-2.5 py-0.5 text-xs font-semibold text-white">
                      {t("stopYourStopBadge")}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </Card>
        )}

        {saveError ? (
          <p role="alert" className="text-sm font-medium text-error">
            {saveError}
          </p>
        ) : null}

        <Button
          className="w-full"
          loading={saving}
          disabled={!selectedStopId}
          onClick={handleSave}
        >
          {saving ? t("savingText") : t("saveAndContinueBtn")}
        </Button>
      </div>
    </main>
  );
}
